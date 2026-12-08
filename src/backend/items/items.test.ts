/**
 * Barang items and the category list (backlog 2.2, 4.4): adding, editing and removing items, and who may do it
 * (1.7: a stranger is refused); the admin-only category editor.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import { runAs } from '../action';
import type { SessionUser } from '../auth/session';
import type { Db } from '../db/client';
import { auditLog, items } from '../db/schema';
import * as orders from '../orders/service';
import { getSetting } from '../settings';
import { makeTrip, makeUser, testDb } from '../testing/db';
import * as trips from '../trips/service';
import { publicTrip } from '../views';
import { categoryListProblem, saveCategories } from './categories';

let db: Db;
beforeAll(async () => {
  db = await testDb();
});

const act = <T extends object>(user: SessionUser, fn: (ctx: Parameters<Parameters<typeof runAs>[3]>[0]) => Promise<T | void>) =>
  runAs(user, '127.0.0.1', {}, fn);
const photo = 'data:image/png;base64,iVBORw0KGgo=';
const kurma = { title: 'Kurma Ajwa', price: 50, quantity: 3, category: 'makanan', subcategory: 'makanan.lainnya', boughtIn: 'SA' as const, image: photo };
const recipient = { recipientName: 'Ibu Sari', recipientPhone: '+6281311112222', recipientAddress: 'Jl. Melati 1, Jakarta' };

async function tripWithItem() {
  const provider = await makeUser(db, { provider: true });
  const trip = await makeTrip(db, provider, 'barang');
  const r = (await act(provider, async (ctx) => ({ ids: await trips.addItems(ctx, trip.id, [kurma]) }))) as { ids: string[] };
  return { provider, trip, itemId: r.ids[0] };
}

describe('items (4.4)', () => {
  it('adds several items at once; they show on the trip page right away with a public photo', async () => {
    const provider = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider, 'barang');
    const r = await act(provider, async (ctx) => ({ ids: await trips.addItems(ctx, trip.id, [kurma, { ...kurma, title: 'Cokelat', quantity: null }]) }));
    expect(r.ok).toBe(true);
    const view = await publicTrip(db, trip);
    expect(view.items.map((i) => i.title).sort()).toEqual(['Cokelat', 'Kurma Ajwa']);
    expect(view.items[0].imageUrl).toMatch(/^\/media\//);
  });

  it('edits an item: moves it out of Lainnya, keeps the photo when none is sent, replaces it when one is', async () => {
    const { provider, trip, itemId } = await tripWithItem();
    const [before] = await db.select().from(items).where(eq(items.id, itemId));
    const edit = { ...kurma, title: 'Kurma Ajwa 1 kg', price: 60, subcategory: 'makanan.dates_and_dried_fruit', image: undefined };
    expect((await act(provider, (ctx) => trips.updateItem(ctx, itemId, edit))).ok).toBe(true);
    let [after] = await db.select().from(items).where(eq(items.id, itemId));
    expect(after).toMatchObject({ title: 'Kurma Ajwa 1 kg', price: 60, subcategory: 'makanan.dates_and_dried_fruit', imageId: before.imageId });
    await act(provider, (ctx) => trips.updateItem(ctx, itemId, { ...edit, image: photo }));
    [after] = await db.select().from(items).where(eq(items.id, itemId));
    expect(after.imageId).not.toBe(before.imageId);
    expect((await publicTrip(db, trip)).items[0].price).toBe(60);
  });

  it('refuses a category pair that is not in the list', async () => {
    const { provider, itemId } = await tripWithItem();
    const r = await act(provider, (ctx) => trips.updateItem(ctx, itemId, { ...kurma, subcategory: 'elektronik.cameras' }));
    expect(r).toMatchObject({ ok: false });
  });

  it('does not let the quantity drop below what accepted orders took', async () => {
    const { provider, trip, itemId } = await tripWithItem();
    const buyer = await makeUser(db);
    const req = (await act(buyer, (ctx) => orders.createRequest(ctx, { kind: 'barang', tripId: trip.id, itemId, quantity: 2, note: null, ...recipient }))) as {
      orderId: string;
    };
    await act(provider, (ctx) => orders.accept(ctx, { orderId: req.orderId }));
    expect(await act(provider, (ctx) => trips.updateItem(ctx, itemId, { ...kurma, quantity: 1 }))).toMatchObject({ ok: false });
    expect((await act(provider, (ctx) => trips.updateItem(ctx, itemId, { ...kurma, quantity: 2 }))).ok).toBe(true);
    expect((await publicTrip(db, trip)).items[0]).toMatchObject({ quantity: 2, sold: 2, left: 0 });
  });

  it('access: a stranger and the buyer cannot edit, add or remove items (1.7)', async () => {
    const { trip, itemId, provider } = await tripWithItem();
    const stranger = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    await act(buyer, (ctx) => orders.createRequest(ctx, { kind: 'barang', tripId: trip.id, itemId, quantity: 1, note: null, ...recipient }));
    for (const u of [stranger, buyer]) {
      await expect(act(u, (ctx) => trips.updateItem(ctx, itemId, { ...kurma, title: 'Hacked' }))).rejects.toThrow(/Tidak ditemukan/);
      await expect(act(u, async (ctx) => ({ ids: await trips.addItems(ctx, trip.id, [kurma]) }))).rejects.toThrow(/Tidak ditemukan/);
      await expect(act(u, (ctx) => trips.removeItem(ctx, itemId))).rejects.toThrow(/Tidak ditemukan/);
    }
    const [row] = await db.select().from(items).where(eq(items.id, itemId));
    expect(row).toMatchObject({ title: 'Kurma Ajwa', removedAt: null });
    expect((await act(provider, (ctx) => trips.removeItem(ctx, itemId))).ok).toBe(true);
    expect((await publicTrip(db, trip)).items).toHaveLength(0);
  });
});

describe('category list editor (2.2)', () => {
  const edited = DEFAULT_CATEGORIES.map((c) => (c.key === 'hobi' ? { ...c, label: 'Hobi dan mainan' } : c));

  it('access: a non-admin is refused and nothing changes', async () => {
    const member = await makeUser(db, { provider: true });
    await expect(act(member, (ctx) => saveCategories(ctx, edited))).rejects.toThrow(/Hanya admin/);
    expect((await getSetting(db, 'categories')).find((c) => c.key === 'hobi')?.label).toBe('Hobi');
  });

  it('the admin saves the list; it is audited and read back from settings', async () => {
    const admin = await makeUser(db, { admin: true });
    expect((await act(admin, (ctx) => saveCategories(ctx, edited))).ok).toBe(true);
    expect((await getSetting(db, 'categories')).find((c) => c.key === 'hobi')?.label).toBe('Hobi dan mainan');
    const log = await db.select().from(auditLog).where(eq(auditLog.actorId, admin.id));
    expect(log.map((l) => l.action)).toContain('settings.categories');
  });

  it('refuses duplicate keys, badly shaped subcategory keys and a category without Lainnya', () => {
    expect(categoryListProblem(DEFAULT_CATEGORIES)).toBeNull();
    expect(categoryListProblem([...DEFAULT_CATEGORIES, DEFAULT_CATEGORIES[0]])).toMatch(/ganda/);
    const noOther = [{ key: 'buku', label: 'Buku', customsWarning: false, subcategories: [{ key: 'buku.novel', label: 'Novel' }] }];
    expect(categoryListProblem(noOther)).toMatch(/Lainnya/);
    const wrongPrefix = [{ key: 'buku', label: 'Buku', customsWarning: false, subcategories: [{ key: 'hobi.lainnya', label: 'Lainnya' }] }];
    expect(categoryListProblem(wrongPrefix)).toMatch(/buku\.<nama>/);
  });
});

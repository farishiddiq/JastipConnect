/**
 * The order engine's rules and its access checks (backlog 1.7: every endpoint has a test showing one user cannot
 * read or change another user's data; 3.1, 4.8, 4.11, 4.12).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { runAs } from '../action';
import type { SessionUser } from '../auth/session';
import type { Db } from '../db/client';
import { items, orders } from '../db/schema';
import { makeTrip, makeUser, testDb } from '../testing/db';
import { orderView, publicTrip } from '../views';
import * as svc from './service';

let db: Db;
beforeAll(async () => {
  db = await testDb();
});

const recipient = { recipientName: 'Ibu Sari', recipientPhone: '+6281311112222', recipientAddress: 'Jl. Melati 1, Jakarta' };
const act = <T extends object>(user: SessionUser, fn: (ctx: Parameters<Parameters<typeof runAs>[3]>[0]) => Promise<T | void>) =>
  runAs(user, '127.0.0.1', {}, fn);

async function bagasiRequest(buyer: SessionUser, tripId: string, declaredKg: number, contents = ['makanan']) {
  return act(buyer, (ctx) => svc.createRequest(ctx, { kind: 'bagasi', tripId, declaredKg, contents, note: null, ...recipient }));
}

describe('Bagasi: kg left with holds (3.1)', () => {
  it('holds kg while pending, keeps them when accepted, frees them when declined', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const r = await bagasiRequest(buyer, trip.id, 5);
    expect(r.ok).toBe(true);
    expect((await svc.kgLeftForTrip(db, trip)).left).toBe(15);
    const orderId = (r as { orderId: string }).orderId;
    expect((await act(provider, (ctx) => svc.accept(ctx, { orderId }))).ok).toBe(true);
    expect(await svc.kgLeftForTrip(db, trip)).toMatchObject({ accepted: 5, held: 0, left: 15 });

    const r2 = await bagasiRequest(buyer, trip.id, 4);
    await act(provider, (ctx) => svc.decline(ctx, (r2 as { orderId: string }).orderId, null));
    expect((await svc.kgLeftForTrip(db, trip)).left).toBe(15);
  });

  it('refuses a request larger than kg left, with the amount left', async () => {
    const provider = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider);
    await bagasiRequest(await makeUser(db), trip.id, 18);
    const r = await bagasiRequest(await makeUser(db), trip.id, 3);
    expect(r).toMatchObject({ ok: false, code: 'over_capacity' });
    expect((r as { error: string }).error).toContain('2 kg');
  });

  it('lets only one of two buyers take the last kg', async () => {
    const provider = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider);
    await bagasiRequest(await makeUser(db), trip.id, 15);
    const [a, b] = await Promise.all([bagasiRequest(await makeUser(db), trip.id, 5), bagasiRequest(await makeUser(db), trip.id, 5)]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect((await svc.kgLeftForTrip(db, trip)).left).toBe(0);
  });

  it('releases an expired hold and tells the buyer', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const r = (await bagasiRequest(buyer, trip.id, 10)) as { orderId: string };
    await db.update(orders).set({ holdExpiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, r.orderId));
    expect((await svc.kgLeftForTrip(db, trip)).left).toBe(20);
    expect(await svc.expireStale(db, undefined, () => {})).toBeGreaterThanOrEqual(1);
    const [o] = await db.select().from(orders).where(eq(orders.id, r.orderId));
    expect(o.status).toBe('expired');
    expect((await act(provider, (ctx) => svc.accept(ctx, { orderId: r.orderId }))).ok).toBe(false);
  });

  it('refuses contents in a category the provider does not accept (2.3)', async () => {
    const provider = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider);
    const r = await bagasiRequest(await makeUser(db), trip.id, 2, ['elektronik']);
    expect(r).toMatchObject({ ok: false, code: 'category_not_accepted' });
    expect((r as { error: string }).error).toContain('Elektronik');
  });

  it('weighs, logs the difference and charges the actual kg (3.4)', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const { orderId } = (await bagasiRequest(buyer, trip.id, 5)) as { orderId: string };
    await act(provider, (ctx) => svc.accept(ctx, { orderId }));
    await act(provider, (ctx) => svc.advance(ctx, orderId));
    expect((await act(provider, (ctx) => svc.recordHandover(ctx, { orderId, actualKg: 6, photo: null }))).ok).toBe(true);
    await act(provider, (ctx) => svc.recordHandover(ctx, { orderId, actualKg: 5.5, photo: null }));
    const view = await orderView(db, buyer, orderId);
    expect(view.order.status).toBe('weighed');
    expect(view.order.amountDue).toBe(165);
    expect(view.events.map((e) => e.type)).toEqual(['requested', 'accepted', 'dropped_off', 'weighed', 'weight_corrected']);
    expect((await publicTrip(db, trip)).kg!.left).toBe(14.5);
  });
});

describe('Barang flow', () => {
  it('runs request → accept with price and fee → bought → shipped → delivered → rated', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider, 'barang');
    const [item] = await db
      .insert(items)
      .values({ tripId: trip.id, title: 'Kurma', price: 50, quantity: 3, category: 'makanan', subcategory: 'makanan.lainnya', boughtIn: 'SA' })
      .returning();
    const r = (await act(buyer, (ctx) => svc.createRequest(ctx, { kind: 'barang', tripId: trip.id, itemId: item.id, quantity: 2, note: null, ...recipient }))) as {
      orderId: string;
    };
    const orderId = r.orderId;
    await act(provider, (ctx) => svc.accept(ctx, { orderId, itemPrice: 110, fee: 20 }));
    const photo = 'data:image/png;base64,iVBORw0KGgo=';
    expect((await act(provider, (ctx) => svc.markBought(ctx, { orderId, itemPhoto: photo, receiptPhoto: photo }))).ok).toBe(true);
    await act(provider, (ctx) => svc.advance(ctx, orderId));
    await act(provider, (ctx) => svc.advance(ctx, orderId));
    expect((await act(buyer, (ctx) => svc.rateProvider(ctx, orderId, 5))).ok).toBe(true);
    expect((await act(buyer, (ctx) => svc.rateProvider(ctx, orderId, 4))).ok).toBe(false);
    const view = await orderView(db, buyer, orderId);
    expect(view.order).toMatchObject({ status: 'delivered', amountDue: 130, rating: 5 });
    expect(view.paymentDetails?.bankName).toBe('BCA');
  });

  it('lets the buyer confirm arrival, only once shipped, and refuses a stranger and the provider', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const stranger = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const { orderId } = (await bagasiRequest(buyer, trip.id, 5)) as { orderId: string };
    await act(provider, (ctx) => svc.accept(ctx, { orderId }));
    expect((await act(buyer, (ctx) => svc.confirmReceived(ctx, orderId))).ok).toBe(false); // not shipped yet
    await act(provider, (ctx) => svc.advance(ctx, orderId));
    await act(provider, (ctx) => svc.recordHandover(ctx, { orderId, actualKg: 5, photo: null }));
    await act(provider, (ctx) => svc.advance(ctx, orderId)); // shipped
    await expect(act(stranger, (ctx) => svc.confirmReceived(ctx, orderId))).rejects.toThrow('Tidak ditemukan');
    await expect(act(provider, (ctx) => svc.confirmReceived(ctx, orderId))).rejects.toThrow('Tidak ditemukan');
    expect((await act(buyer, (ctx) => svc.confirmReceived(ctx, orderId))).ok).toBe(true);
    const view = await orderView(db, buyer, orderId);
    expect(view.order.status).toBe('delivered');
  });

  it('does not let a buyer ask for more than is left', async () => {
    const provider = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider, 'barang');
    const [item] = await db
      .insert(items)
      .values({ tripId: trip.id, title: 'Cokelat', price: 10, quantity: 1, category: 'makanan', subcategory: 'makanan.lainnya', boughtIn: 'SA' })
      .returning();
    const r = await act(await makeUser(db), (ctx) => svc.createRequest(ctx, { kind: 'barang', tripId: trip.id, itemId: item.id, quantity: 2, note: null, ...recipient }));
    expect(r).toMatchObject({ ok: false, code: 'over_quantity' });
  });
});

describe('access: one user cannot read or change another user’s orders (1.1, 1.7)', () => {
  it('hides an order from a stranger and from the wrong party', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const stranger = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider);
    const { orderId } = (await bagasiRequest(buyer, trip.id, 2)) as { orderId: string };

    await expect(orderView(db, stranger, orderId)).rejects.toThrow(/Tidak ditemukan/);
    await expect(act(stranger, (ctx) => svc.accept(ctx, { orderId }))).rejects.toThrow(/Tidak ditemukan/);
    await expect(act(stranger, (ctx) => svc.sendMessage(ctx, orderId, 'hai'))).rejects.toThrow(/Tidak ditemukan/);
    await expect(act(stranger, (ctx) => svc.cancel(ctx, orderId))).rejects.toThrow(/Tidak ditemukan/);
    // The buyer cannot do the provider's steps, nor the provider the buyer's.
    await expect(act(buyer, (ctx) => svc.accept(ctx, { orderId }))).rejects.toThrow(/Tidak ditemukan/);
    await expect(act(buyer, (ctx) => svc.setPaid(ctx, orderId, true))).rejects.toThrow(/Tidak ditemukan/);
    await expect(act(provider, (ctx) => svc.cancel(ctx, orderId))).rejects.toThrow(/Tidak ditemukan/);
  });

  it('shows the provider’s bank details to the buyer only once accepted, and never on the public trip', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const { orderId } = (await bagasiRequest(buyer, trip.id, 2)) as { orderId: string };
    expect((await orderView(db, buyer, orderId)).paymentDetails).toBeNull();
    await act(provider, (ctx) => svc.accept(ctx, { orderId }));
    expect((await orderView(db, buyer, orderId)).paymentDetails?.accountNumber).toBe('123');
    expect((await orderView(db, buyer, orderId)).buyer.phone).toBeNull();
    const pub = JSON.stringify(await publicTrip(db, trip));
    expect(pub).not.toContain('123');
    expect(pub).not.toMatch(/@test\.local|\+62/);
  });
});

describe('cancellation (4.8) and new-buyer limit (4.11)', () => {
  it('cancels freely before the deadline and frees the kg', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const { orderId } = (await bagasiRequest(buyer, trip.id, 8)) as { orderId: string };
    expect(await act(buyer, (ctx) => svc.cancel(ctx, orderId))).toMatchObject({ ok: true, cancelled: true });
    expect((await svc.kgLeftForTrip(db, trip)).left).toBe(20);
  });

  it('limits a buyer with no delivered order to 3 pending requests', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider);
    for (let i = 0; i < 3; i++) expect((await bagasiRequest(buyer, trip.id, 1)).ok).toBe(true);
    expect(await bagasiRequest(buyer, trip.id, 1)).toMatchObject({ ok: false, code: 'new_buyer_limit' });
  });
});

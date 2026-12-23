/**
 * What an order keeps when something around it changes: the trip is edited, the admin removes the listing or blocks the
 * provider, the amount is set by hand, or the hold runs out (backlog 3.1, 3.5, 4.1, 4.6, 4.8). Also who is told.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { buyerCancel } from '@/lib/domain/orders';
import { runAs, type Ctx } from '../action';
import { blockUser, removeTrip } from '../admin/service';
import type { SessionUser } from '../auth/session';
import type { Db } from '../db/client';
import { devOutbox, notifications, orders, trips, users } from '../db/schema';
import { deleteAccount } from '../profile/service';
import { makeTrip, makeUser, testDb } from '../testing/db';
import { updateTrip } from '../trips/service';
import { orderView } from '../views';
import * as svc from './service';

let db: Db;
let admin: SessionUser;
beforeAll(async () => {
  db = await testDb();
  admin = await makeUser(db, { admin: true });
});

const recipient = { recipientName: 'Ibu Sari', recipientPhone: '+6281311112222', recipientAddress: 'Jl. Melati 1, Jakarta' };
const act = <T extends object>(user: SessionUser, fn: (ctx: Ctx) => Promise<T | void>) => runAs(user, '127.0.0.1', {}, fn);
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const row = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const notices = (userId: string, title: string) => db.select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.title, title)));
const sentTo = (to: string) => db.select().from(devOutbox).where(eq(devOutbox.to, to));

async function request(buyer: SessionUser, tripId: string, declaredKg = 5) {
  const r = await act(buyer, (ctx) => svc.createRequest(ctx, { kind: 'bagasi', tripId, declaredKg, contents: ['makanan'], note: null, ...recipient }));
  if (!r.ok) throw new Error(r.error);
  return r.orderId;
}

/** An order at 30 SAR/kg on an open Bagasi trip, accepted unless told otherwise. */
async function setup(opts: { accept?: boolean } = {}) {
  const provider = await makeUser(db, { provider: true });
  const buyer = await makeUser(db);
  const trip = await makeTrip(db, provider);
  const orderId = await request(buyer, trip.id);
  if (opts.accept !== false) expect((await act(provider, (ctx) => svc.accept(ctx, { orderId }))).ok).toBe(true);
  return { provider, buyer, trip, orderId };
}

type Trip = typeof trips.$inferSelect;
const editTrip = (user: SessionUser, t: Trip, over: Partial<Trip>) =>
  act(user, (ctx) => updateTrip(ctx, t.id, { ...t, ...over, coverImage: null, acknowledgeProhibited: true }, 5));

describe('editing a trip does not change the terms of its orders', () => {
  it('keeps the price and currency of the request, also when it is accepted and weighed later', async () => {
    const { provider, buyer, trip, orderId } = await setup({ accept: false });
    expect((await editTrip(provider, trip, { pricePerKg: 100, currency: 'IDR' })).ok).toBe(true);
    await act(provider, (ctx) => svc.accept(ctx, { orderId }));
    await act(provider, (ctx) => svc.recordHandover(ctx, { orderId, actualKg: 6, photo: null }));
    expect(await row(orderId)).toMatchObject({ pricePerKg: 30, currency: 'SAR', amountDue: 180 });

    const later = await request(buyer, trip.id, 2);
    expect(await row(later)).toMatchObject({ pricePerKg: 100, currency: 'IDR', amountDue: 200 });
  });

  it('keeps free cancellation until the deadline agreed at the request, and extends it with the trip', async () => {
    const { provider, buyer, trip, orderId } = await setup();
    expect((await editTrip(provider, trip, { deadline: day(-1) })).ok).toBe(true);
    expect((await orderView(db, buyer, orderId)).cancel).toBe('free');
    expect(await act(buyer, (ctx) => svc.cancel(ctx, orderId))).toMatchObject({ ok: true, cancelled: true });

    const o = { status: 'accepted' as const, agreedDeadline: '2027-01-05', tripDeadline: '2027-01-03', providerBlocked: false };
    expect(buyerCancel(o, '2027-01-05')).toBe('free');
    expect(buyerCancel(o, '2027-01-06')).toBe('ask');
    expect(buyerCancel({ ...o, tripDeadline: '2027-01-08' }, '2027-01-06')).toBe('free');
    expect(buyerCancel({ ...o, status: 'weighed' }, '2027-01-01')).toBeNull();
  });

  it('tells buyers with an order in progress about new dates, and only about those', async () => {
    const { provider, buyer, trip, orderId } = await setup();
    const gone = await makeUser(db);
    const cancelled = await request(gone, trip.id, 1);
    await act(gone, (ctx) => svc.cancel(ctx, cancelled));

    await editTrip(provider, trip, { title: 'Judul baru', pricePerKg: 31 });
    expect(await notices(buyer.id, 'Tanggal trip berubah')).toHaveLength(0);
    await editTrip(provider, trip, { departureDate: day(9), deadline: day(7) });
    const [n, ...rest] = await notices(buyer.id, 'Tanggal trip berubah');
    expect(rest).toHaveLength(0);
    expect(n.link).toBe(`/orders/${orderId}`);
    expect((await sentTo(buyer.email!)).some((m) => m.subject === 'Tanggal trip berubah')).toBe(true);
    expect(await notices(gone.id, 'Tanggal trip berubah')).toHaveLength(0);
  });

  it('access: a stranger and the buyer cannot edit the trip', async () => {
    const { buyer, trip } = await setup();
    await expect(editTrip(await makeUser(db, { provider: true }), trip, { pricePerKg: 1 })).rejects.toThrow(/Tidak ditemukan/);
    await expect(editTrip(buyer, trip, { pricePerKg: 1 })).rejects.toThrow(/Tidak ditemukan/);
  });
});

describe('orders on a listing the admin removed (4.6)', () => {
  it('run on to the end, and the buyer is told', async () => {
    const { provider, buyer, trip, orderId } = await setup();
    await act(admin, (ctx) => removeTrip(ctx, trip.id, 'Laporan'));
    const [n] = await notices(buyer.id, 'Listing dihapus admin');
    expect(n).toMatchObject({ link: `/orders/${orderId}`, body: expect.stringContaining('tetap berjalan') });

    expect((await act(provider, (ctx) => svc.recordHandover(ctx, { orderId, actualKg: 5, photo: null }))).ok).toBe(true);
    expect((await act(buyer, (ctx) => svc.submitPaymentProof(ctx, { orderId, note: 'Sudah transfer', image: null }))).ok).toBe(true);
    expect((await act(provider, (ctx) => svc.setPaid(ctx, orderId, true))).ok).toBe(true);
    expect(await act(provider, (ctx) => svc.shipAll(ctx, trip.id, null))).toMatchObject({ ok: true, shipped: 1 });
    expect((await act(buyer, (ctx) => svc.confirmReceived(ctx, orderId))).ok).toBe(true);
    expect((await act(buyer, (ctx) => deleteAccount(ctx))).ok).toBe(true);
  });

  it('cannot be accepted any more, but the buyer can cancel a waiting request', async () => {
    const { provider, buyer, trip, orderId } = await setup({ accept: false });
    await act(admin, (ctx) => removeTrip(ctx, trip.id, 'Laporan'));
    expect((await notices(buyer.id, 'Listing dihapus admin'))[0].body).toContain('tidak bisa diterima');
    expect(await act(provider, (ctx) => svc.accept(ctx, { orderId }))).toMatchObject({ ok: false, error: expect.stringContaining('dihapus admin') });
    expect(await act(buyer, (ctx) => svc.cancel(ctx, orderId))).toMatchObject({ ok: true, cancelled: true });
  });

  it('access: a stranger still cannot reach them, nor the buyer the provider’s steps', async () => {
    const { buyer, trip, orderId } = await setup();
    await act(admin, (ctx) => removeTrip(ctx, trip.id, 'Laporan'));
    const stranger = await makeUser(db, { provider: true });
    await expect(act(stranger, (ctx) => svc.cancel(ctx, orderId))).rejects.toThrow(/Tidak ditemukan/);
    await expect(act(stranger, (ctx) => svc.advance(ctx, orderId))).rejects.toThrow(/Tidak ditemukan/);
    await expect(act(buyer, (ctx) => svc.advance(ctx, orderId))).rejects.toThrow(/Tidak ditemukan/);
    expect(await act(stranger, (ctx) => svc.shipAll(ctx, trip.id, null))).toMatchObject({ ok: false });
  });

  it('can be cancelled at any step once the provider is blocked, also on a closed trip', async () => {
    const { provider, buyer, trip, orderId } = await setup();
    await act(provider, (ctx) => svc.recordHandover(ctx, { orderId, actualKg: 5, photo: null }));
    await db.update(trips).set({ status: 'closed' }).where(eq(trips.id, trip.id));
    expect(await act(buyer, (ctx) => svc.cancel(ctx, orderId))).toMatchObject({ ok: false });

    await act(admin, (ctx) => blockUser(ctx, provider.id, 'Penipuan'));
    expect((await notices(buyer.id, 'Listing dihapus admin'))[0].body).toContain('diblokir');
    expect(await orderView(db, buyer, orderId)).toMatchObject({ cancel: 'free', providerBlocked: true });
    expect(await act(buyer, (ctx) => svc.cancel(ctx, orderId))).toMatchObject({ ok: true, cancelled: true });
    expect((await row(orderId)).status).toBe('cancelled');
  });
});

describe('who is told, and how', () => {
  it('sends the message to the verified phone of a buyer without an email, never to an unverified one', async () => {
    const { provider, buyer, orderId } = await setup();
    await db.update(users).set({ email: null, phone: '+6281399990001', phoneVerifiedAt: null }).where(eq(users.id, buyer.id));
    await act(provider, (ctx) => svc.advance(ctx, orderId));
    expect(await sentTo('+6281399990001')).toHaveLength(0);

    await db.update(users).set({ phoneVerifiedAt: new Date() }).where(eq(users.id, buyer.id));
    await act(provider, (ctx) => svc.recordHandover(ctx, { orderId, actualKg: 5, photo: null }));
    const sent = await sentTo('+6281399990001');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ channel: 'phone', subject: 'Titipan ditimbang', body: expect.stringContaining(`/orders/${orderId}`) });
  });

  it('tells the buyer when the provider changes the amount due, not when it stays the same', async () => {
    const { provider, buyer, orderId } = await setup();
    await act(provider, (ctx) => svc.setAmountDue(ctx, orderId, 150));
    expect(await notices(buyer.id, 'Tagihan berubah')).toHaveLength(0);
    await act(provider, (ctx) => svc.setAmountDue(ctx, orderId, 175));
    const [n] = await notices(buyer.id, 'Tagihan berubah');
    expect(n.body).toContain('175 SAR');
    expect(n.body).toContain('150 SAR');
    expect((await sentTo(buyer.email!)).some((m) => m.subject === 'Tagihan berubah')).toBe(true);
    await expect(act(buyer, (ctx) => svc.setAmountDue(ctx, orderId, 1))).rejects.toThrow(/Tidak ditemukan/);
  });

  it('emails the buyer whose hold ran out, also when another buyer’s request finds it', async () => {
    const { buyer, trip, orderId } = await setup({ accept: false });
    await db.update(orders).set({ holdExpiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, orderId));
    await request(await makeUser(db), trip.id, 1);
    expect((await row(orderId)).status).toBe('expired');
    expect((await sentTo(buyer.email!)).filter((m) => m.subject === 'Request kedaluwarsa')).toHaveLength(1);
  });
});

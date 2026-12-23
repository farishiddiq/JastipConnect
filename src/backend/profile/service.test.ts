/**
 * The user's own account (backlog 4.7, 4.10, 1.4) and its access rules: a stranger cannot reach another user's rows.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { runAs, type Ctx } from '../action';
import { providerGaps } from '../auth/provider';
import { requestMagicLink } from '../auth/login';
import { loadSessionUser, type SessionUser } from '../auth/session';
import type { Db } from '../db/client';
import { auditLog, devOutbox, loginTokens, media, notifications, orders, paymentDetails, savedTrips, sessions, trips, users } from '../db/schema';
import * as orderSvc from '../orders/service';
import { makeTrip, makeUser, testDb } from '../testing/db';
import { orderView } from '../views';
import * as svc from './service';

let db: Db;
beforeAll(async () => {
  db = await testDb();
});

const act = <T extends object>(user: SessionUser, fn: (ctx: Ctx) => Promise<T | void>) => runAs(user, '127.0.0.1', {}, fn);
const recipient = { recipientName: 'Ibu Sari', recipientPhone: '+6281311112222', recipientAddress: 'Jl. Melati 1, Jakarta' };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function acceptedOrder(provider: SessionUser, buyer: SessionUser) {
  const trip = await makeTrip(db, provider);
  const r = (await act(buyer, (ctx) => orderSvc.createRequest(ctx, { kind: 'bagasi', tripId: trip.id, declaredKg: 2, contents: ['makanan'], note: null, ...recipient }))) as {
    ok: true;
    orderId: string;
  };
  expect((await act(provider, (ctx) => orderSvc.accept(ctx, { orderId: r.orderId }))).ok).toBe(true);
  return { trip, orderId: r.orderId };
}

describe('payment details and the change lock (4.10)', () => {
  it('applies the first details at once, and later changes only after the delay, with alerts and a log', async () => {
    const u = await makeUser(db);
    await db.update(users).set({ phone: '+6281299990001', phoneVerifiedAt: new Date() }).where(eq(users.id, u.id));
    const first = await act(u, (ctx) => svc.savePaymentDetails(ctx, { bankName: 'BCA', accountName: 'Satu', accountNumber: '1111222233' }));
    expect(first).toMatchObject({ ok: true, immediate: true });
    expect((await svc.myProfile(db, u)).paymentDetails?.accountNumber).toBe('1111222233');

    const second = await act(u, (ctx) => svc.savePaymentDetails(ctx, { bankName: 'BNI', accountName: 'Satu', accountNumber: '9999888877' }));
    expect(second).toMatchObject({ ok: true, immediate: false });
    const hours = ((second as { effectiveAt: Date }).effectiveAt.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    const p = await svc.myProfile(db, u);
    expect(p.paymentDetails?.accountNumber).toBe('1111222233');
    expect(p.pendingPaymentDetails?.accountNumber).toBe('9999888877');

    const mail = await db.select().from(devOutbox).where(eq(devOutbox.to, u.email!));
    const sms = await db.select().from(devOutbox).where(eq(devOutbox.to, '+6281299990001'));
    expect(mail.filter((m) => /Rekening/.test(m.subject))).toHaveLength(2);
    expect(sms).toHaveLength(2);
    expect(sms[1].body).toContain('8877');
    const log = await db.select().from(auditLog).where(and(eq(auditLog.targetId, u.id)));
    expect(log.map((l) => l.action)).toEqual(['payment_details.added', 'payment_details.changed']);
  });

  it('keeps open orders on the old details until the provider confirms, and refuses that before the delay', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    await db.update(paymentDetails).set({ effectiveAt: new Date(Date.now() - 2 * 86_400_000) }).where(eq(paymentDetails.userId, provider.id));
    const { orderId } = await acceptedOrder(provider, buyer);
    const [old] = await db.select().from(orders).where(eq(orders.id, orderId));

    await act(provider, (ctx) => svc.savePaymentDetails(ctx, { bankName: 'Mandiri', accountName: 'Baru', accountNumber: '5555666677' }));
    const early = await act(provider, (ctx) => svc.applyPaymentToOpenOrders(ctx));
    expect(early).toMatchObject({ ok: false, code: 'not_yet' });
    // A new order accepted now still gets the old details.
    const { orderId: second } = await acceptedOrder(provider, await makeUser(db));
    expect((await db.select().from(orders).where(eq(orders.id, second)))[0].paymentDetailId).toBe(old.paymentDetailId);

    // The delay passes.
    await db.update(paymentDetails).set({ effectiveAt: new Date(Date.now() - 1000) }).where(eq(paymentDetails.accountNumber, '5555666677'));
    expect((await db.select().from(orders).where(eq(orders.id, orderId)))[0].paymentDetailId).toBe(old.paymentDetailId);
    const applied = await act(provider, (ctx) => svc.applyPaymentToOpenOrders(ctx));
    expect(applied).toMatchObject({ ok: true, updated: 2 });
    const view = await orderView(db, buyer, orderId);
    expect(view.paymentDetails?.accountNumber).toBe('5555666677');
    expect((await db.select().from(notifications).where(eq(notifications.userId, buyer.id))).some((n) => n.title === 'Rekening penyedia berubah')).toBe(true);
  });

  it('makes payment details one of the three provider steps (1.4)', async () => {
    const u = await makeUser(db);
    expect(await providerGaps(db, u)).toContain('payment');
    await act(u, (ctx) => svc.savePaymentDetails(ctx, { bankName: 'BSI', accountName: 'X', accountNumber: '12345678' }));
    expect(await providerGaps(db, u)).not.toContain('payment');
  });
});

describe('profile and contact email (4.7)', () => {
  it('edits name, city, bio and avatar of the signed-in user only', async () => {
    const u = await makeUser(db);
    const other = await makeUser(db, { name: 'Tetap' });
    expect((await act(u, (ctx) => svc.updateProfile(ctx, { name: 'Nama Baru', city: 'Jeddah', bio: 'Halo', avatar: PNG }))).ok).toBe(true);
    const p = await svc.myProfile(db, u);
    expect(p).toMatchObject({ name: 'Nama Baru', city: 'Jeddah', bio: 'Halo' });
    expect(p.avatarUrl).toMatch(/^\/media\//);
    expect((await db.select().from(users).where(eq(users.id, other.id)))[0].name).toBe('Tetap');
  });

  it('changes the email only once the link sent to the new address is opened', async () => {
    const u = await makeUser(db);
    const before = u.email;
    expect((await act(u, (ctx) => svc.requestEmailChange(ctx, 'baru@test.local'))).ok).toBe(true);
    expect((await db.select().from(users).where(eq(users.id, u.id)))[0].email).toBe(before);
    expect((await svc.myProfile(db, u)).pendingEmail).toBe('baru@test.local');
    const [msg] = await db.select().from(devOutbox).where(eq(devOutbox.to, 'baru@test.local'));
    const token = msg.body.match(/emailToken=([A-Za-z0-9_-]+)/)![1];
    expect((await db.select().from(devOutbox).where(eq(devOutbox.to, before!))).some((m) => /ganti email/i.test(m.subject))).toBe(true);
    await svc.confirmEmailChange(db, token);
    expect((await db.select().from(users).where(eq(users.id, u.id)))[0].email).toBe('baru@test.local');
    await expect(svc.confirmEmailChange(db, token)).rejects.toThrow(/kedaluwarsa/);
  });

  it("refuses an email that belongs to another account", async () => {
    const u = await makeUser(db);
    const other = await makeUser(db);
    expect(await act(u, (ctx) => svc.requestEmailChange(ctx, other.email!))).toMatchObject({ ok: false, code: 'email_taken' });
  });
});

describe('delete account (4.7)', () => {
  it('is refused while an order is open, then removes personal data and keeps the order for the other party', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const { orderId } = await acceptedOrder(provider, buyer);
    expect(await act(buyer, (ctx) => svc.deleteAccount(ctx))).toMatchObject({ ok: false, code: 'open_orders' });
    expect(await act(provider, (ctx) => svc.deleteAccount(ctx))).toMatchObject({ ok: false, code: 'open_orders' });

    await db.update(orders).set({ status: 'delivered' }).where(eq(orders.id, orderId));
    await db.insert(sessions).values({ id: `s-${provider.id}`, userId: provider.id, expiresAt: new Date(Date.now() + 86_400_000) });
    expect((await act(provider, (ctx) => svc.deleteAccount(ctx))).ok).toBe(true);
    const [u] = await db.select().from(users).where(eq(users.id, provider.id));
    expect(u).toMatchObject({ name: 'Akun dihapus', email: null, phone: null, bio: null, city: null, avatarId: null });
    expect(u.deletedAt).not.toBeNull();
    expect(await db.select().from(paymentDetails).where(eq(paymentDetails.userId, provider.id))).toHaveLength(0);
    expect(await db.select().from(sessions).where(eq(sessions.userId, provider.id))).toHaveLength(0);
    expect(await loadSessionUser(db, provider.id)).toBeNull();
    expect(await db.select().from(orders).where(eq(orders.id, orderId))).toHaveLength(1);
    expect((await db.select().from(trips).where(eq(trips.ownerId, provider.id)))[0].removedAt).not.toBeNull();
  });
});

describe('delete account: what is left behind (4.7)', () => {
  it('removes sign-in links with their drafts, recipients and tickets of that person, and nobody else’s', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const { trip, orderId } = await acceptedOrder(provider, buyer);
    const other = await acceptedOrder(provider, await makeUser(db));
    await db.update(orders).set({ status: 'delivered', note: 'Titip ke tetangga' }).where(eq(orders.tripId, trip.id));
    await db.update(orders).set({ status: 'delivered' }).where(eq(orders.id, other.orderId));
    const ask = (channel: 'email' | 'phone', target: string) =>
      requestMagicLink(db, { channel, target, signup: { name: 'Nama', acceptTerms: true }, draft: { recipientAddress: 'Jl. Rahasia 9' } }, () => {});
    await ask('email', buyer.email!);
    await ask('email', 'orang.lain@test.local');
    await ask('phone', provider.phone!);
    const links = async (target: string) => (await db.select().from(loginTokens).where(eq(loginTokens.target, target))).length;

    expect((await act(buyer, (ctx) => svc.deleteAccount(ctx))).ok).toBe(true);
    expect(await links(buyer.email!)).toBe(0);
    expect(await links('orang.lain@test.local')).toBe(1);
    expect(await links(provider.phone!)).toBe(1);
    const one = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
    expect(await one(orderId)).toMatchObject({ recipientName: 'Dihapus', recipientPhone: '-', recipientAddress: '-', note: null });
    expect(await one(other.orderId)).toMatchObject(recipient);

    expect((await act(provider, (ctx) => svc.uploadTicket(ctx, trip.id, PNG))).ok).toBe(true);
    expect((await act(provider, (ctx) => svc.deleteAccount(ctx))).ok).toBe(true);
    expect(await links(provider.phone!)).toBe(0);
    expect(await db.select().from(media).where(eq(media.ownerId, provider.id))).toHaveLength(0);
    expect(await one(other.orderId)).toMatchObject(recipient);
  });
});

describe('saved listings, bell and tickets: a stranger is refused', () => {
  it('saves and unsaves a visible trip, never a draft', async () => {
    const provider = await makeUser(db, { provider: true });
    const u = await makeUser(db);
    const trip = await makeTrip(db, provider);
    expect(await act(u, (ctx) => svc.toggleSaved(ctx, trip.id))).toMatchObject({ ok: true, saved: true });
    expect(await db.select().from(savedTrips).where(eq(savedTrips.userId, u.id))).toHaveLength(1);
    expect(await act(u, (ctx) => svc.toggleSaved(ctx, trip.id))).toMatchObject({ ok: true, saved: false });
    await db.update(trips).set({ status: 'draft' }).where(eq(trips.id, trip.id));
    await expect(act(u, (ctx) => svc.toggleSaved(ctx, trip.id))).rejects.toThrow(/Tidak ditemukan/);
  });

  it("marks only the user's own notifications read", async () => {
    const a = await makeUser(db);
    const b = await makeUser(db);
    const [nb] = await db.insert(notifications).values({ userId: b.id, title: 'Untuk B' }).returning();
    await db.insert(notifications).values({ userId: a.id, title: 'Untuk A' });
    await act(a, (ctx) => svc.markNotificationsRead(ctx, [nb.id]));
    expect((await db.select().from(notifications).where(eq(notifications.id, nb.id)))[0].readAt).toBeNull();
    await act(a, (ctx) => svc.markNotificationsRead(ctx));
    expect((await svc.myNotifications(db, a)).unread).toBe(0);
    expect((await svc.myNotifications(db, b)).unread).toBe(1);
  });

  it("uploads a ticket for the provider's own trip only", async () => {
    const provider = await makeUser(db, { provider: true });
    const stranger = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider);
    await expect(act(stranger, (ctx) => svc.uploadTicket(ctx, trip.id, PNG))).rejects.toThrow(/Tidak ditemukan/);
    await expect(svc.ticketStatus(db, stranger, trip.id)).rejects.toThrow(/Tidak ditemukan/);
    expect((await act(provider, (ctx) => svc.uploadTicket(ctx, trip.id, PNG))).ok).toBe(true);
    expect(await svc.ticketStatus(db, provider, trip.id)).toMatchObject({ status: 'pending' });
  });

  it('counts trust facts without personal data', async () => {
    const provider = await makeUser(db, { provider: true });
    const facts = await svc.trustFacts(db, provider.id);
    expect(facts).toMatchObject({ phoneVerified: true, completedOrders: 0, openReports: 0 });
    expect(Object.keys(facts!)).not.toContain('email');
  });
});


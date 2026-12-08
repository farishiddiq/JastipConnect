/**
 * Moderation and the platform's own tools (backlog 4.6, 4.11, 4.13, 1.7, and the kept paid plans). Access: a non-admin
 * is refused on every admin action; a blocked user cannot sign in or act; sign-in, reports and leads are rate limited.
 *
 * The request context (cookie, client IP) is mocked so `userAction` runs exactly as it does behind a server function.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

const req = vi.hoisted(() => ({ cookie: undefined as string | undefined, ip: '10.0.0.1' }));
vi.mock('@tanstack/react-start/server', () => ({
  getCookie: () => req.cookie,
  setCookie: () => {},
  deleteCookie: () => {},
  getRequestIP: () => req.ip,
}));

import { runAs, userAction, type Ctx } from '../action';
import { completeMagicLink, requestMagicLink } from '../auth/login';
import { providerGaps } from '../auth/provider';
import { hashToken, loadSessionUser, newToken, type SessionUser } from '../auth/session';
import type { Db } from '../db/client';
import { auditLog, devOutbox, notifications, partnerLeads, purchases, reports, sessions, trips } from '../db/schema';
import * as orderSvc from '../orders/service';
import * as plans from '../plans/service';
import { hit } from '../rateLimit';
import { createReport } from '../reports/service';
import { setSetting } from '../settings';
import { track } from '../audit';
import { makeTrip, makeUser, testDb } from '../testing/db';
import * as svc from './service';

let db: Db;
let admin: SessionUser;
beforeAll(async () => {
  db = await testDb();
  admin = await makeUser(db, { admin: true, name: 'Admin' });
});
beforeEach(() => {
  req.cookie = undefined;
  req.ip = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
});

const act = <T extends object>(user: SessionUser, fn: (ctx: Ctx) => Promise<T | void>) => runAs(user, '127.0.0.1', {}, fn);
const recipient = { recipientName: 'Ibu Sari', recipientPhone: '+6281311112222', recipientAddress: 'Jl. Melati 1, Jakarta' };

/** Signs the user in as the browser would: a session row and its cookie. */
async function signIn(user: SessionUser) {
  const token = newToken();
  await db.insert(sessions).values({ id: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + 86_400_000) });
  req.cookie = token;
}

describe('admin actions refuse anyone but the admin', () => {
  it('refuses a member on every admin action, through the gate and in the service', async () => {
    const member = await makeUser(db);
    const provider = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider);
    await signIn(member);
    await expect(userAction({ admin: true }, async () => {})).rejects.toThrow(/Hanya admin/);
    const calls: ((ctx: Ctx) => Promise<unknown>)[] = [
      (ctx) => svc.removeTrip(ctx, trip.id, 'x'),
      (ctx) => svc.restoreTrip(ctx, trip.id),
      (ctx) => svc.blockUser(ctx, provider.id, 'x'),
      (ctx) => svc.unblockUser(ctx, provider.id),
      (ctx) => svc.reviewTicket(ctx, { tripId: trip.id, approve: true, note: null }),
      (ctx) => svc.setReportStatus(ctx, trip.id, 'resolved'),
      (ctx) => svc.saveSettingAction(ctx, 'holdHours', 1),
      (ctx) => svc.saveTextAction(ctx, 'terms', 'x'),
    ];
    for (const call of calls) await expect(act(member, async (ctx) => void (await call(ctx)))).rejects.toThrow(/Hanya admin/);
    expect((await db.select().from(trips).where(eq(trips.id, trip.id)))[0].removedAt).toBeNull();
  });

  it('refuses a signed-out visitor', async () => {
    await expect(userAction({}, async () => {})).rejects.toThrow(/masuk/);
  });
});

describe('block (4.6): a blocked user is signed out, cannot sign in and cannot post', () => {
  it('ends every session and refuses the account afterwards', async () => {
    const bad = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, bad);
    await signIn(bad);
    expect((await userAction({}, async () => ({ fine: true })))).toMatchObject({ ok: true });

    expect((await act(admin, (ctx) => svc.blockUser(ctx, bad.id, 'Penipuan'))).ok).toBe(true);
    expect(await db.select().from(sessions).where(eq(sessions.userId, bad.id))).toHaveLength(0);
    expect(await loadSessionUser(db, bad.id)).toBeNull();
    // The old cookie no longer works: posting a trip or anything else is refused.
    await expect(userAction({}, async () => {})).rejects.toThrow(/masuk/);
    // A fresh session (e.g. made before the block finished) is refused as well.
    await signIn(bad);
    await expect(userAction({}, async () => {})).rejects.toThrow(/masuk/);
    // Signing in again by magic link is refused.
    const queued: (() => Promise<void>)[] = [];
    await requestMagicLink(db, { channel: 'email', target: bad.email! }, (fn) => queued.push(fn));
    for (const fn of queued) await fn();
    const msgs = await db.select().from(devOutbox).where(eq(devOutbox.to, bad.email!));
    const token = msgs[msgs.length - 1].body.match(/token=([A-Za-z0-9_-]+)/)![1];
    await expect(completeMagicLink(db, token)).rejects.toThrow(/diblokir/);
    // Their open listing is taken down; the action is in the log.
    expect((await db.select().from(trips).where(eq(trips.id, trip.id)))[0].removedReason).toBe('Akun diblokir');
    expect((await db.select().from(auditLog).where(eq(auditLog.targetId, bad.id))).map((a) => a.action)).toContain('user.blocked');

    expect((await act(admin, (ctx) => svc.unblockUser(ctx, bad.id))).ok).toBe(true);
    expect(await loadSessionUser(db, bad.id)).not.toBeNull();
  });

  it('cannot block yourself', async () => {
    expect(await act(admin, (ctx) => svc.blockUser(ctx, admin.id, 'x'))).toMatchObject({ ok: false });
  });
});

describe('remove a listing (4.6)', () => {
  it('takes the trip out of reach for new requests, and back on restore', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const trip = await makeTrip(db, provider);
    expect((await act(admin, (ctx) => svc.removeTrip(ctx, trip.id, 'Barang terlarang'))).ok).toBe(true);
    const req1 = act(buyer, (ctx) => orderSvc.createRequest(ctx, { kind: 'bagasi', tripId: trip.id, declaredKg: 1, contents: ['makanan'], note: null, ...recipient }));
    await expect(req1).rejects.toThrow(/Tidak ditemukan/);
    expect((await db.select().from(notifications).where(eq(notifications.userId, provider.id)))[0].title).toBe('Listing dihapus admin');
    expect((await act(admin, (ctx) => svc.restoreTrip(ctx, trip.id))).ok).toBe(true);
    const req2 = await act(buyer, (ctx) => orderSvc.createRequest(ctx, { kind: 'bagasi', tripId: trip.id, declaredKg: 1, contents: ['makanan'], note: null, ...recipient }));
    expect(req2.ok).toBe(true);
  });
});

describe('reports (4.6)', () => {
  it('records a report, answers with the exact thanks text and emails every admin', async () => {
    const provider = await makeUser(db, { provider: true });
    const reporter = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const r = await act(reporter, (ctx) => createReport(ctx, { targetType: 'trip', targetId: trip.id, reason: 'Informasi menyesatkan', note: 'Tanggal salah' }));
    expect(r).toMatchObject({
      ok: true,
      thanks: 'Terima kasih. Kami mencatat setiap laporan dan dapat menghapus listing atau memblokir akun. Kami tidak dapat mengembalikan uang atau menyelesaikan sengketa.',
    });
    const mail = await db.select().from(devOutbox).where(eq(devOutbox.to, admin.email!));
    expect(mail.some((m) => m.subject.startsWith('Laporan baru'))).toBe(true);
    const list = await svc.listReports(db);
    expect(list[0]).toMatchObject({ reason: 'Informasi menyesatkan', status: 'open', target: { tripId: trip.id, userId: provider.id } });
    expect((await act(admin, (ctx) => svc.setReportStatus(ctx, list[0].id, 'resolved'))).ok).toBe(true);
  });

  it('lets a provider report a buyer from an order, and nobody else report that order', async () => {
    const provider = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    const stranger = await makeUser(db);
    const trip = await makeTrip(db, provider);
    const o = (await act(buyer, (ctx) => orderSvc.createRequest(ctx, { kind: 'bagasi', tripId: trip.id, declaredKg: 1, contents: ['makanan'], note: null, ...recipient }))) as { orderId: string };
    expect((await act(provider, (ctx) => createReport(ctx, { targetType: 'order', targetId: o.orderId, reason: 'Perilaku tidak sopan', note: null }))).ok).toBe(true);
    const [rep] = (await svc.listReports(db)).filter((x) => x.targetType === 'order');
    expect(rep.target.userId).toBe(buyer.id);
    await expect(act(stranger, (ctx) => createReport(ctx, { targetType: 'order', targetId: o.orderId, reason: 'Spam', note: null }))).rejects.toThrow(/Tidak ditemukan/);
    expect(await act(provider, (ctx) => createReport(ctx, { targetType: 'trip', targetId: trip.id, reason: 'Spam', note: null }))).toMatchObject({ ok: false });
  });

  it('limits reports per user and per IP', async () => {
    await setSetting(db, 'rateLimits', { ...(await import('@/lib/domain/settings')).SETTINGS.rateLimits.default, report: { max: 2, windowMinutes: 60 } }, admin.id);
    const reporter = await makeUser(db);
    const target = await makeUser(db);
    await signIn(reporter);
    const send = () => userAction({ rate: 'report' }, (ctx) => createReport(ctx, { targetType: 'user', targetId: target.id, reason: 'Spam', note: null }));
    expect((await send()).ok).toBe(true);
    expect((await send()).ok).toBe(true);
    await expect(send()).rejects.toThrow(/Terlalu banyak/);
    // Another account from the same IP is limited too.
    await signIn(await makeUser(db));
    await expect(send()).rejects.toThrow(/Terlalu banyak/);
    expect(await db.select().from(reports).where(eq(reports.targetId, target.id))).toHaveLength(2);
    await setSetting(db, 'rateLimits', (await import('@/lib/domain/settings')).SETTINGS.rateLimits.default, admin.id);
  });
});

describe('sign-in requests are limited per IP and per target (1.7, 4.11)', () => {
  it('refuses the sixth link for one address from any IP, and the sixth request from one IP for any address', async () => {
    const keys = (ip: string, target: string) => [`ip:${ip}`, `target:${target}`];
    for (let i = 0; i < 5; i++) await hit('signIn', keys(`1.1.1.${i}`, 'victim@test.local'));
    await expect(hit('signIn', keys('1.1.1.99', 'victim@test.local'))).rejects.toThrow(/Terlalu banyak/);
    for (let i = 0; i < 5; i++) await hit('signIn', keys('2.2.2.2', `t${i}@test.local`));
    await expect(hit('signIn', keys('2.2.2.2', 'fresh@test.local'))).rejects.toThrow(/Terlalu banyak/);
  });
});

describe('tickets, texts and settings', () => {
  it('approves a ticket proof', async () => {
    const provider = await makeUser(db, { provider: true });
    const trip = await makeTrip(db, provider);
    expect(await act(admin, (ctx) => svc.reviewTicket(ctx, { tripId: trip.id, approve: true, note: null }))).toMatchObject({ ok: false });
    await db.update(trips).set({ ticketProofId: trip.id, ticketStatus: 'pending' }).where(eq(trips.id, trip.id));
    expect((await act(admin, (ctx) => svc.reviewTicket(ctx, { tripId: trip.id, approve: true, note: 'OK' }))).ok).toBe(true);
    expect((await db.select().from(trips).where(eq(trips.id, trip.id)))[0].ticketStatus).toBe('approved');
  });

  it('saving the terms bumps the version, so providers must accept again', async () => {
    const provider = await makeUser(db, { provider: true });
    expect(await providerGaps(db, provider)).toEqual([]);
    expect(await act(admin, (ctx) => svc.saveTextAction(ctx, 'terms', 'Syarat baru'))).toMatchObject({ ok: true, version: 1 });
    expect(await providerGaps(db, provider)).toEqual(['terms']);
    const texts = await svc.allTexts(db);
    expect(texts.find((t) => t.key === 'terms')).toMatchObject({ version: 1, body: 'Syarat baru' });
  });

  it('validates and logs settings', async () => {
    expect(await act(admin, (ctx) => svc.saveSettingAction(ctx, 'holdHours', -1))).toMatchObject({ ok: false });
    expect((await act(admin, (ctx) => svc.saveSettingAction(ctx, 'holdHours', 12))).ok).toBe(true);
    expect((await svc.allSettings(db)).holdHours).toBe(12);
    expect((await db.select().from(auditLog).where(eq(auditLog.targetId, 'holdHours')))[0].action).toBe('setting.changed');
    await act(admin, (ctx) => svc.saveSettingAction(ctx, 'holdHours', 24));
  });
});

describe('usage numbers and revenue (4.13)', () => {
  it('counts events per day and per trip, and providers with a first and a second trip', async () => {
    const before = (await svc.usageNumbers(db)).providers;
    const one = await makeUser(db, { provider: true });
    const two = await makeUser(db, { provider: true });
    const t = await makeTrip(db, one);
    await makeTrip(db, two);
    await makeTrip(db, two);
    await track(db, 'listing_viewed', t.id);
    await track(db, 'listing_viewed', t.id);
    await track(db, 'share_clicked', t.id);
    const u = await svc.usageNumbers(db);
    expect(u.providers.firstTrip - before.firstTrip).toBe(2);
    expect(u.providers.secondTrip - before.secondTrip).toBe(1);
    expect(u.perTrip.find((x) => x.id === t.id)?.counts).toMatchObject({ listing_viewed: 2, share_clicked: 1 });
    expect(u.perDay.find((d) => d.name === 'listing_viewed')!.count).toBeGreaterThanOrEqual(2);
  });
});

describe('paid plans (kept; simulated checkout)', () => {
  it('refuses while plans are off, and outside the test site', async () => {
    const provider = await makeUser(db, { provider: true });
    expect(await act(provider, (ctx) => plans.purchasePlan(ctx, { kind: 'pro', method: 'qris' }))).toMatchObject({ ok: false, code: 'plans_off' });
    await setSetting(db, 'paidPlansEnabled', true, admin.id);
    vi.stubEnv('DEMO_MODE', 'false');
    expect(await act(provider, (ctx) => plans.purchasePlan(ctx, { kind: 'pro', method: 'qris' }))).toMatchObject({ ok: false, code: 'no_payment_provider' });
    vi.unstubAllEnvs();
  });

  it('records a purchase on the test site, extends Pro, and boosts only own open trips', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    await setSetting(db, 'paidPlansEnabled', true, admin.id);
    const provider = await makeUser(db, { provider: true });
    const other = await makeUser(db, { provider: true });
    const a = (await act(provider, (ctx) => plans.purchasePlan(ctx, { kind: 'pro', method: 'qris' }))) as { ok: true; expiresAt: string };
    const b = (await act(provider, (ctx) => plans.purchasePlan(ctx, { kind: 'pro', method: 'va' }))) as { ok: true; expiresAt: string };
    const days = (new Date(b.expiresAt).getTime() - new Date(a.expiresAt).getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(30);
    const othersTrip = await makeTrip(db, other);
    await expect(act(provider, (ctx) => plans.purchasePlan(ctx, { kind: 'boost', method: 'card', tripId: othersTrip.id }))).rejects.toThrow(/Tidak ditemukan/);
    const mine = await makeTrip(db, provider);
    expect((await act(provider, (ctx) => plans.purchasePlan(ctx, { kind: 'boost', method: 'card', tripId: mine.id }))).ok).toBe(true);
    const plan = await plans.myPlan(db, provider, mine.id);
    expect(plan.proUntil).not.toBeNull();
    expect(plan.featuredUntil).not.toBeNull();
    expect((await svc.revenueByMonth(db))[0].total).toBeGreaterThanOrEqual(99_000 * 2 + 25_000);
    expect(await db.select().from(purchases).where(eq(purchases.userId, provider.id))).toHaveLength(3);
    await setSetting(db, 'paidPlansEnabled', false, admin.id);
    vi.unstubAllEnvs();
  });

  it('stores a partnership lead for the admin', async () => {
    await plans.createLead(db, { company: 'Kurma Al-Madinah', contactName: 'Rina', contact: 'rina@contoh.id', message: null }, null);
    expect((await svc.listLeads(db)).some((l) => l.company === 'Kurma Al-Madinah')).toBe(true);
    expect(await db.select().from(partnerLeads)).not.toHaveLength(0);
  });
});



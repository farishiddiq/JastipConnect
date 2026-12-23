/**
 * The admin's tools (backlog 4.6, 4.13, and the kept ticket reviews, leads, revenue). Every function checks the
 * admin role itself (besides the `admin` gate of userAction), and every change is written to the audit log.
 * Server-only.
 */
import { and, desc, eq, gte, ilike, inArray, isNotNull, isNull, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { ENDED, type OrderStatus } from '@/lib/domain/orders';
import { SETTINGS, type SettingKey } from '@/lib/domain/settings';
import { TEXT_KEYS, type TextKey } from '@/lib/domain/texts';
import type { Ctx } from '../action';
import { endAllSessions, type SessionUser } from '../auth/session';
import type { DbOrTx } from '../db/client';
import { auditLog, orders, partnerLeads, purchases, reports, texts, trips, usageEvents, users } from '../db/schema';
import { HttpError, UserError } from '../errors';
import { mediaUrl } from '../media';
import { getSetting, getText, saveText, setSetting } from '../settings';
import { removeTripInput, blockInput, ticketReviewInput, settingInput, textInput } from './input';

export function requireAdmin(user: SessionUser) {
  if (user.role !== 'admin') throw new HttpError(403, 'Hanya admin.');
}

/** The database for an admin read, after checking the signed-in user is an admin (server only). */
export async function adminDb() {
  const { requireUser } = await import('../action');
  const { getDb } = await import('../db/client');
  requireAdmin(await requireUser());
  return getDb();
}
const notFound = () => new HttpError(404, 'Tidak ditemukan.');

// ── Reading ────────────────────────────────────────────────────────────────────────────────────

/** Every report, newest first, with what it points at and who could be blocked for it. */
export async function listReports(db: DbOrTx) {
  const rows = await db
    .select({ report: reports, reporterName: users.name })
    .from(reports)
    .innerJoin(users, eq(users.id, reports.reporterId))
    .orderBy(desc(reports.createdAt))
    .limit(300);
  const out = [];
  for (const { report: r, reporterName } of rows) {
    let target: { label: string; link: string | null; userId: string | null; userName: string | null; blocked: boolean; tripId: string | null; removed: boolean } = {
      label: 'Tidak ditemukan',
      link: null,
      userId: null,
      userName: null,
      blocked: false,
      tripId: null,
      removed: false,
    };
    if (r.targetType === 'trip' || r.targetType === 'order') {
      const [o] = r.targetType === 'order' ? await db.select().from(orders).where(eq(orders.id, r.targetId)) : [];
      const tripId = r.targetType === 'trip' ? r.targetId : o?.tripId;
      const [t] = tripId
        ? await db
            .select({ id: trips.id, code: trips.code, title: trips.title, removedAt: trips.removedAt, ownerId: trips.ownerId, ownerName: users.name, ownerBlocked: users.blockedAt })
            .from(trips)
            .innerJoin(users, eq(users.id, trips.ownerId))
            .where(eq(trips.id, tripId))
        : [];
      if (t && r.targetType === 'trip')
        target = { label: `${t.title} (${t.code}) · ${t.ownerName}`, link: `/t/${t.code}`, userId: t.ownerId, userName: t.ownerName, blocked: !!t.ownerBlocked, tripId: t.id, removed: !!t.removedAt };
      if (t && o) {
        // From an order, the reported party is the other side.
        const otherId = r.reporterId === o.buyerId ? t.ownerId : o.buyerId;
        const [other] = await db.select({ name: users.name, blockedAt: users.blockedAt }).from(users).where(eq(users.id, otherId));
        target = { label: `Order di ${t.title} (${t.code}) · ${other?.name ?? '-'}`, link: `/orders/${o.id}`, userId: otherId, userName: other?.name ?? null, blocked: !!other?.blockedAt, tripId: t.id, removed: !!t.removedAt };
      }
    } else {
      const [u] = await db.select({ id: users.id, name: users.name, blockedAt: users.blockedAt }).from(users).where(eq(users.id, r.targetId));
      if (u) target = { label: u.name, link: `/p/${u.id}`, userId: u.id, userName: u.name, blocked: !!u.blockedAt, tripId: null, removed: false };
    }
    out.push({
      id: r.id,
      targetType: r.targetType,
      reason: r.reason,
      note: r.note,
      status: r.status,
      createdAt: r.createdAt,
      resolvedAt: r.resolvedAt,
      reporterId: r.reporterId,
      reporterName,
      target,
    });
  }
  return out;
}

export async function listUsers(db: DbOrTx, q: string | undefined) {
  const like = q ? `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      city: users.city,
      role: users.role,
      blockedAt: users.blockedAt,
      blockedReason: users.blockedReason,
      deletedAt: users.deletedAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(like ? or(ilike(users.name, like), ilike(users.email, like), ilike(users.phone, like)) : undefined)
    .orderBy(desc(users.blockedAt), desc(users.createdAt))
    .limit(50);
}

export async function listTickets(db: DbOrTx) {
  const rows = await db
    .select({
      id: trips.id,
      code: trips.code,
      title: trips.title,
      departureDate: trips.departureDate,
      originCity: trips.originCity,
      destinationCity: trips.destinationCity,
      ticketStatus: trips.ticketStatus,
      ticketProofId: trips.ticketProofId,
      ticketNote: trips.ticketNote,
      ticketReviewedAt: trips.ticketReviewedAt,
      ownerName: users.name,
    })
    .from(trips)
    .innerJoin(users, eq(users.id, trips.ownerId))
    .where(inArray(trips.ticketStatus, ['pending', 'approved', 'rejected']))
    .orderBy(sql`${trips.ticketStatus} = 'pending' desc`, desc(trips.updatedAt))
    .limit(100);
  return rows.map(({ ticketProofId, ...r }) => ({ ...r, proofUrl: mediaUrl(ticketProofId) }));
}

export async function listLeads(db: DbOrTx) {
  return db.select().from(partnerLeads).orderBy(desc(partnerLeads.createdAt)).limit(200);
}

/** Paid-plan revenue by month (simulated purchases while no payment provider exists). */
export async function revenueByMonth(db: DbOrTx) {
  const month = sql<string>`to_char(${purchases.createdAt} at time zone 'Asia/Jakarta', 'YYYY-MM')`;
  return db
    .select({ month, total: sql<number>`sum(${purchases.amountIdr})::int`, count: sql<number>`count(*)::int` })
    .from(purchases)
    .groupBy(month)
    .orderBy(desc(month));
}

/**
 * Usage numbers (backlog 4.13): counts per day and per trip of the recorded events, and how many providers posted a
 * first and a second trip (counted from trips, so no personal data is read or shown).
 */
export async function usageNumbers(db: DbOrTx, days = 30) {
  const since = sql`current_date - ${days - 1}::int`;
  const perDay = await db
    .select({ day: usageEvents.day, name: usageEvents.name, count: sql<number>`count(*)::int` })
    .from(usageEvents)
    .where(gte(usageEvents.day, since))
    .groupBy(usageEvents.day, usageEvents.name)
    .orderBy(desc(usageEvents.day));
  const perTripRows = await db
    .select({ tripId: usageEvents.tripId, name: usageEvents.name, count: sql<number>`count(*)::int` })
    .from(usageEvents)
    .where(isNotNull(usageEvents.tripId))
    .groupBy(usageEvents.tripId, usageEvents.name);
  const tripIds = [...new Set(perTripRows.map((r) => r.tripId!))];
  const tripInfo = tripIds.length ? await db.select({ id: trips.id, code: trips.code, title: trips.title }).from(trips).where(inArray(trips.id, tripIds)) : [];
  const perTrip = tripInfo
    .map((t) => ({ ...t, counts: Object.fromEntries(perTripRows.filter((r) => r.tripId === t.id).map((r) => [r.name, r.count])) as Record<string, number> }))
    .sort((a, b) => Object.values(b.counts).reduce((s, n) => s + n, 0) - Object.values(a.counts).reduce((s, n) => s + n, 0));
  const posted = db
    .select({ ownerId: trips.ownerId, n: sql<number>`count(*)`.as('n') })
    .from(trips)
    .where(isNotNull(trips.publishedAt))
    .groupBy(trips.ownerId)
    .as('posted');
  const [providers] = await db
    .select({ firstTrip: sql<number>`count(*) filter (where ${posted.n} >= 1)::int`, secondTrip: sql<number>`count(*) filter (where ${posted.n} >= 2)::int` })
    .from(posted);
  return { perDay, perTrip, providers };
}

export async function auditTail(db: DbOrTx) {
  return db
    .select({ id: auditLog.id, at: auditLog.at, action: auditLog.action, targetType: auditLog.targetType, targetId: auditLog.targetId, data: auditLog.data, actorName: users.name })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .orderBy(desc(auditLog.id))
    .limit(60);
}

export async function allTexts(db: DbOrTx) {
  const out = [];
  for (const key of TEXT_KEYS) {
    const current = await getText(db, key);
    const versions = await db
      .select({ version: texts.version, createdAt: texts.createdAt, by: users.name })
      .from(texts)
      .leftJoin(users, eq(users.id, texts.createdBy))
      .where(eq(texts.key, key))
      .orderBy(desc(texts.version))
      .limit(10);
    out.push({ key, body: current.body, version: current.version, versions });
  }
  return out;
}

export async function allSettings(db: DbOrTx) {
  const out = {} as Record<SettingKey, unknown>;
  for (const k of Object.keys(SETTINGS) as SettingKey[]) out[k] = await getSetting(db, k);
  return out as { [K in SettingKey]: Awaited<ReturnType<typeof getSetting<K>>> };
}

// ── Acting ─────────────────────────────────────────────────────────────────────────────────────

export async function setReportStatus(ctx: Ctx, reportId: string, status: 'open' | 'resolved') {
  requireAdmin(ctx.user);
  const done = status === 'resolved';
  const [r] = await ctx.db
    .update(reports)
    .set({ status, resolvedAt: done ? new Date() : null, resolvedBy: done ? ctx.user.id : null })
    .where(eq(reports.id, reportId))
    .returning({ id: reports.id });
  if (!r) throw notFound();
  await ctx.audit(done ? 'report.resolved' : 'report.reopened', { type: 'report', id: reportId });
}

/** Removes a listing: it vanishes from search and from its public page (owner and admin still see it). */
/** Tells every buyer with an order in progress on these trips what the admin's action means for it. */
async function tellBuyers(ctx: Ctx, where: SQL, body: (o: { status: OrderStatus; title: string }) => string) {
  const rows = await ctx.db
    .select({ id: orders.id, buyerId: orders.buyerId, status: orders.status, title: trips.title })
    .from(orders)
    .innerJoin(trips, eq(trips.id, orders.tripId))
    .where(and(where, notInArray(orders.status, [...ENDED])));
  for (const o of rows) await ctx.notify(o.buyerId, { title: 'Listing dihapus admin', body: body(o), link: `/orders/${o.id}`, email: true });
}

/** Takes a listing down. No new requests; orders already accepted go on, and their buyers are told. */
export async function removeTrip(ctx: Ctx, tripId: string, reason: string) {
  requireAdmin(ctx.user);
  const [t] = await ctx.db
    .update(trips)
    .set({ removedAt: new Date(), removedReason: reason, updatedAt: new Date() })
    .where(and(eq(trips.id, tripId), isNull(trips.removedAt)))
    .returning({ id: trips.id, ownerId: trips.ownerId, title: trips.title });
  if (!t) throw new UserError('Listing tidak ditemukan atau sudah dihapus.');
  await ctx.audit('trip.removed', { type: 'trip', id: tripId }, { reason });
  await ctx.notify(t.ownerId, { title: 'Listing dihapus admin', body: `"${t.title}" dihapus. Alasan: ${reason}`, link: '/trips', email: true });
  await tellBuyers(ctx, eq(trips.id, tripId), (o) =>
    o.status === 'requested'
      ? `"${o.title}" dihapus admin, jadi request Anda tidak bisa diterima lagi.`
      : `"${o.title}" dihapus admin. Order Anda tetap berjalan seperti biasa.`,
  );
}

export async function restoreTrip(ctx: Ctx, tripId: string) {
  requireAdmin(ctx.user);
  const [t] = await ctx.db
    .update(trips)
    .set({ removedAt: null, removedReason: null, updatedAt: new Date() })
    .where(and(eq(trips.id, tripId), isNotNull(trips.removedAt)))
    .returning({ id: trips.id });
  if (!t) throw new UserError('Listing tidak sedang dihapus.');
  await ctx.audit('trip.restored', { type: 'trip', id: tripId });
}

/**
 * Blocks an account: it is signed out everywhere at once, cannot sign in (auth/login.ts) and cannot act (sessions of
 * blocked users resolve to no user, auth/session.ts). Its listings are removed from view too, and its buyers are told
 * they may cancel at any step (lib/domain/orders.ts `buyerCancel`), because nobody can finish those orders.
 */
export async function blockUser(ctx: Ctx, userId: string, reason: string) {
  requireAdmin(ctx.user);
  if (userId === ctx.user.id) throw new UserError('Anda tidak bisa memblokir akun sendiri.');
  const [u] = await ctx.db
    .update(users)
    .set({ blockedAt: new Date(), blockedReason: reason })
    .where(and(eq(users.id, userId), isNull(users.blockedAt), isNull(users.deletedAt)))
    .returning({ id: users.id, role: users.role });
  if (!u) throw new UserError('Akun tidak ditemukan atau sudah diblokir.');
  await endAllSessions(ctx.db, userId);
  const removed = await ctx.db
    .update(trips)
    .set({ removedAt: new Date(), removedReason: 'Akun diblokir', updatedAt: new Date() })
    .where(and(eq(trips.ownerId, userId), isNull(trips.removedAt), inArray(trips.status, ['draft', 'open'])))
    .returning({ id: trips.id });
  await tellBuyers(ctx, eq(trips.ownerId, userId), (o) => `Akun penyedia "${o.title}" diblokir. Order Anda bisa dibatalkan kapan saja.`);
  await ctx.audit('user.blocked', { type: 'user', id: userId }, { reason, tripsRemoved: removed.length });
}

/** Unblocks; listings removed by the block stay removed until the admin restores them one by one. */
export async function unblockUser(ctx: Ctx, userId: string) {
  requireAdmin(ctx.user);
  const [u] = await ctx.db
    .update(users)
    .set({ blockedAt: null, blockedReason: null })
    .where(and(eq(users.id, userId), isNotNull(users.blockedAt)))
    .returning({ id: users.id });
  if (!u) throw new UserError('Akun tidak sedang diblokir.');
  await ctx.audit('user.unblocked', { type: 'user', id: userId });
}

export async function reviewTicket(ctx: Ctx, input: z.output<typeof ticketReviewInput>) {
  requireAdmin(ctx.user);
  const [t] = await ctx.db
    .update(trips)
    .set({ ticketStatus: input.approve ? 'approved' : 'rejected', ticketReviewedAt: new Date(), ticketReviewedBy: ctx.user.id, ticketNote: input.note })
    .where(and(eq(trips.id, input.tripId), isNotNull(trips.ticketProofId)))
    .returning({ ownerId: trips.ownerId, title: trips.title });
  if (!t) throw new UserError('Trip ini tidak punya bukti tiket.');
  await ctx.audit(input.approve ? 'ticket.approved' : 'ticket.rejected', { type: 'trip', id: input.tripId }, { note: input.note });
  await ctx.notify(t.ownerId, {
    title: input.approve ? 'Tiket terverifikasi' : 'Bukti tiket ditolak',
    body: `"${t.title}"${input.note ? `: ${input.note}` : ''}`,
    link: '/trips',
  });
}

export async function saveSettingAction(ctx: Ctx, key: SettingKey, value: unknown) {
  requireAdmin(ctx.user);
  const parsed = SETTINGS[key].schema.safeParse(value);
  if (!parsed.success) throw new UserError(`Nilai tidak valid: ${parsed.error.issues[0]?.message ?? key}`);
  const before = await getSetting(ctx.db, key);
  await setSetting(ctx.db, key, parsed.data, ctx.user.id);
  await ctx.audit('setting.changed', { type: 'setting', id: key }, { before: before as unknown, after: parsed.data as unknown });
}

/** Saves a new version. A new terms version means every user must accept again (header prompt, provider gate). */
export async function saveTextAction(ctx: Ctx, key: TextKey, body: string) {
  requireAdmin(ctx.user);
  const current = await getText(ctx.db, key);
  if (current.body === body) throw new UserError('Tidak ada perubahan.');
  const version = await saveText(ctx.db, key, body, ctx.user.id);
  await ctx.audit('text.saved', { type: 'text', id: key }, { version });
  return { version };
}

export { removeTripInput, blockInput, ticketReviewInput, settingInput, textInput };

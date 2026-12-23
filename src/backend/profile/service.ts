/**
 * The user's own account (backlog 1.4, 4.7, 4.10): profile, contact email, payment details with the change lock,
 * account deletion, saved listings and the bell. Every function acts on `ctx.user` only, so nobody can touch another
 * account through them. Server-only; called from ./functions.ts and tests.
 */
import { and, desc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { isOpen, type OrderStatus } from '@/lib/domain/orders';
import type { Ctx } from '../action';
import { audit } from '../audit';
import { ownTrip } from '../access';
import { currentPaymentDetails } from '../auth/provider';
import { endAllSessions, hashToken, newToken, type SessionUser } from '../auth/session';
import type { DbOrTx } from '../db/client';
import { loginTokens, media, notifications, orders, paymentDetails, reports, savedTrips, trips, users } from '../db/schema';
import { env } from '../env';
import { HttpError, UserError } from '../errors';
import { mediaUrl, saveMedia } from '../media';
import { send } from '../messaging/send';
import { getSetting } from '../settings';
import { profileInput, paymentInput } from './input';

const EMAIL_LINK_MINUTES = 60;
/** Order steps after acceptance and before the end: these carry a payment detail row. */
const OPEN_ACCEPTED: OrderStatus[] = ['accepted', 'dropped_off', 'weighed', 'bought', 'shipped'];

/** A time as people in Indonesia and Saudi Arabia read it in messages. */
export const formatWib = (d: Date) =>
  `${d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} WIB`;
const last4 = (n: string) => `•••• ${n.slice(-4)}`;

// ── Reading my account ─────────────────────────────────────────────────────────────────────────

/** Everything the profile page shows. Private: it is the user's own account. */
export async function myProfile(db: DbOrTx, user: SessionUser) {
  const [u] = await db.select().from(users).where(eq(users.id, user.id));
  const now = new Date();
  const current = await currentPaymentDetails(db, user.id, now);
  const pending = await db
    .select()
    .from(paymentDetails)
    .where(and(eq(paymentDetails.userId, user.id), gt(paymentDetails.effectiveAt, now)))
    .orderBy(desc(paymentDetails.effectiveAt))
    .limit(1);
  // Open accepted orders still on older details: the "apply to open orders" button is offered for these.
  const stale = current
    ? await db
        .select({ n: sql<number>`count(*)::int` })
        .from(orders)
        .innerJoin(trips, eq(trips.id, orders.tripId))
        .where(and(eq(trips.ownerId, user.id), inArray(orders.status, OPEN_ACCEPTED), or(isNull(orders.paymentDetailId), ne(orders.paymentDetailId, current.id))))
    : [{ n: 0 }];
  const [emailChange] = await db
    .select({ target: loginTokens.target, expiresAt: loginTokens.expiresAt })
    .from(loginTokens)
    .where(and(eq(loginTokens.userId, user.id), eq(loginTokens.purpose, 'change_email'), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, now)))
    .orderBy(desc(loginTokens.createdAt))
    .limit(1);
  const pd = (r: typeof paymentDetails.$inferSelect | null | undefined) =>
    r ? { id: r.id, bankName: r.bankName, accountName: r.accountName, accountNumber: r.accountNumber, effectiveAt: r.effectiveAt, createdAt: r.createdAt } : null;
  return {
    id: u.id,
    name: u.name,
    city: u.city,
    bio: u.bio,
    avatarUrl: mediaUrl(u.avatarId),
    email: u.email,
    phone: u.phone,
    phoneVerified: !!u.phoneVerifiedAt,
    termsVersion: u.termsVersion,
    termsAcceptedAt: u.termsAcceptedAt,
    memberSince: u.createdAt,
    paymentDetails: pd(current),
    pendingPaymentDetails: pd(pending[0]),
    ordersOnOldDetails: stale[0].n,
    paymentDetailDelayHours: await getSetting(db, 'paymentDetailDelayHours'),
    pendingEmail: emailChange?.target ?? null,
  };
}
export type MyProfile = Awaited<ReturnType<typeof myProfile>>;

// ── Profile ────────────────────────────────────────────────────────────────────────────────────

export async function updateProfile(ctx: Ctx, input: z.output<typeof profileInput>) {
  const [u] = await ctx.db.select({ avatarId: users.avatarId }).from(users).where(eq(users.id, ctx.user.id));
  let avatarId = u.avatarId;
  if (input.avatar !== undefined) {
    if (u.avatarId) await ctx.db.delete(media).where(and(eq(media.id, u.avatarId), eq(media.ownerId, ctx.user.id)));
    // Avatars are public (shown on the profile), so stored with a public kind.
    avatarId = input.avatar ? await saveMedia(ctx.db, ctx.user.id, 'trip', input.avatar) : null;
  }
  await ctx.db.update(users).set({ name: input.name, city: input.city, bio: input.bio, avatarId }).where(eq(users.id, ctx.user.id));
}

// ── Contact email: applies only once the link sent to the new address is opened ────────────────

export async function requestEmailChange(ctx: Ctx, newEmail: string) {
  const [taken] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, newEmail));
  if (taken?.id === ctx.user.id) throw new UserError('Ini sudah email Anda.');
  if (taken) throw new UserError('Email ini sudah dipakai akun lain.', 'email_taken');
  const token = newToken();
  await ctx.db.insert(loginTokens).values({
    id: hashToken(token),
    purpose: 'change_email',
    channel: 'email',
    target: newEmail,
    userId: ctx.user.id,
    expiresAt: new Date(Date.now() + EMAIL_LINK_MINUTES * 60_000),
  });
  await ctx.audit('email.change_requested', { type: 'user', id: ctx.user.id });
  const link = `${env.appUrl()}/profile?emailToken=${token}`;
  const old = ctx.user.email;
  ctx.afterCommit(() =>
    send({
      channel: 'email',
      to: newEmail,
      subject: 'Konfirmasi email baru JastipConnect',
      body: `Buka link ini untuk memakai alamat ini sebagai email akun JastipConnect Anda (berlaku ${EMAIL_LINK_MINUTES} menit):\n${link}\n\nAbaikan pesan ini jika Anda tidak memintanya.`,
    }),
  );
  if (old)
    ctx.afterCommit(() =>
      send({
        channel: 'email',
        to: old,
        subject: 'Permintaan ganti email JastipConnect',
        body: `Ada permintaan mengganti email akun Anda. Email lama tetap berlaku sampai link di email baru dibuka.\n\nJika ini bukan Anda, keluar dari semua perangkat lewat halaman Profil dan laporkan ke kami.`,
      }),
    );
}

/** Opening the link proves the user holds the new address. Works without a session (another device). */
export async function confirmEmailChange(db: DbOrTx, token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) throw new UserError('Link tidak valid atau sudah kedaluwarsa.', 'link_invalid');
  const [row] = await db
    .update(loginTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(loginTokens.id, hashToken(token)), eq(loginTokens.purpose, 'change_email'), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, new Date())))
    .returning();
  if (!row?.userId) throw new UserError('Link tidak valid atau sudah kedaluwarsa.', 'link_invalid');
  const [u] = await db.select({ blockedAt: users.blockedAt, deletedAt: users.deletedAt }).from(users).where(eq(users.id, row.userId));
  if (!u || u.blockedAt || u.deletedAt) throw new UserError('Link tidak valid atau sudah kedaluwarsa.', 'link_invalid');
  const [taken] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, row.target), ne(users.id, row.userId)));
  if (taken) throw new UserError('Email ini sudah dipakai akun lain.', 'email_taken');
  await db.update(users).set({ email: row.target, emailVerifiedAt: new Date() }).where(eq(users.id, row.userId));
  await audit(db, row.userId, 'email.changed', { type: 'user', id: row.userId });
  return { email: row.target };
}

// ── Payment details with the change lock (4.10) ────────────────────────────────────────────────

/**
 * Saves new payment details as a new row. The first details apply at once; a later change applies to new orders
 * only after `paymentDetailDelayHours`. Every change alerts the provider by email and phone, and is logged.
 */
export async function savePaymentDetails(ctx: Ctx, input: z.output<typeof paymentInput>) {
  const [{ n }] = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(paymentDetails).where(eq(paymentDetails.userId, ctx.user.id));
  const delayHours = await getSetting(ctx.db, 'paymentDetailDelayHours');
  const now = new Date();
  const first = n === 0;
  const effectiveAt = first ? now : new Date(now.getTime() + delayHours * 3_600_000);
  // A change that is still waiting is replaced by the newer one, so only one change is ever pending.
  if (!first) await ctx.db.delete(paymentDetails).where(and(eq(paymentDetails.userId, ctx.user.id), gt(paymentDetails.effectiveAt, now)));
  const [row] = await ctx.db
    .insert(paymentDetails)
    .values({ userId: ctx.user.id, bankName: input.bankName, accountName: input.accountName, accountNumber: input.accountNumber, effectiveAt })
    .returning();
  await ctx.audit(first ? 'payment_details.added' : 'payment_details.changed', { type: 'user', id: ctx.user.id }, {
    paymentDetailId: row.id,
    bankName: input.bankName,
    account: last4(input.accountNumber),
    effectiveAt: effectiveAt.toISOString(),
  });

  const [u] = await ctx.db.select({ email: users.email, phone: users.phone }).from(users).where(eq(users.id, ctx.user.id));
  const when = first ? 'sekarang' : `mulai ${formatWib(effectiveAt)} (untuk order baru)`;
  const body =
    `Rekening pembayaran akun JastipConnect Anda ${first ? 'ditambahkan' : 'diubah'}: ${input.bankName} ${last4(input.accountNumber)} a.n. ${input.accountName}. Berlaku ${when}.` +
    `\n\nJika ini bukan Anda, segera ubah kembali di halaman Profil dan laporkan ke kami.\n${env.appUrl()}/profile`;
  const subject = first ? 'Rekening pembayaran ditambahkan' : 'Rekening pembayaran diubah';
  if (u.email) ctx.afterCommit(() => send({ channel: 'email', to: u.email!, subject, body }));
  if (u.phone) ctx.afterCommit(() => send({ channel: 'phone', to: u.phone!, subject, body }));
  return { effectiveAt, immediate: first };
}

/**
 * The provider confirms that open orders should show the new details. Only once those details are in force:
 * before the delay has passed, the new details apply to nothing, not even by confirmation.
 */
export async function applyPaymentToOpenOrders(ctx: Ctx) {
  const now = new Date();
  const [pending] = await ctx.db
    .select({ effectiveAt: paymentDetails.effectiveAt })
    .from(paymentDetails)
    .where(and(eq(paymentDetails.userId, ctx.user.id), gt(paymentDetails.effectiveAt, now)))
    .limit(1);
  if (pending) throw new UserError(`Rekening baru baru berlaku mulai ${formatWib(pending.effectiveAt)}. Coba lagi setelah itu.`, 'not_yet');
  const current = await currentPaymentDetails(ctx.db, ctx.user.id, now);
  if (!current) throw new UserError('Isi rekening pembayaran dulu.');
  const mine = ctx.db.select({ id: trips.id }).from(trips).where(eq(trips.ownerId, ctx.user.id));
  const moved = await ctx.db
    .update(orders)
    .set({ paymentDetailId: current.id, updatedAt: now })
    .where(
      and(
        inArray(orders.tripId, mine),
        inArray(orders.status, OPEN_ACCEPTED),
        or(isNull(orders.paymentDetailId), ne(orders.paymentDetailId, current.id)),
      ),
    )
    .returning({ id: orders.id, buyerId: orders.buyerId });
  for (const o of moved)
    await ctx.notify(o.buyerId, {
      title: 'Rekening penyedia berubah',
      body: 'Penyedia mengganti rekening pembayaran untuk order Anda. Bayar hanya ke rekening yang tertera di order.',
      link: `/orders/${o.id}`,
      email: true,
    });
  await ctx.audit('payment_details.applied_to_open_orders', { type: 'user', id: ctx.user.id }, { paymentDetailId: current.id, orders: moved.length });
  return { updated: moved.length };
}

// ── Delete account (4.7) ───────────────────────────────────────────────────────────────────────

/**
 * Refused while any order as buyer, or on the user's trips, is open. Otherwise removes the personal data and ends
 * every session; orders stay (without the person's details) for the other party's record. That covers sign-in links
 * sent to their email or phone, the recipients on orders they placed, and their ticket pictures.
 */
export async function deleteAccount(ctx: Ctx) {
  const uid = ctx.user.id;
  // Lock the user's row so no request can be accepted halfway through.
  await ctx.db.select({ id: users.id }).from(users).where(eq(users.id, uid)).for('update');
  const mine = await ctx.db
    .select({ status: orders.status })
    .from(orders)
    .innerJoin(trips, eq(trips.id, orders.tripId))
    .where(or(eq(orders.buyerId, uid), eq(trips.ownerId, uid)));
  const open = mine.filter((o) => isOpen(o.status)).length;
  if (open) throw new UserError(`Akun belum bisa dihapus: masih ada ${open} order berjalan. Selesaikan atau batalkan dulu.`, 'open_orders');

  const now = new Date();
  const pdIds = ctx.db.select({ id: paymentDetails.id }).from(paymentDetails).where(eq(paymentDetails.userId, uid));
  await ctx.db.update(orders).set({ paymentDetailId: null }).where(inArray(orders.paymentDetailId, pdIds));
  await ctx.db.delete(paymentDetails).where(eq(paymentDetails.userId, uid));
  const [u] = await ctx.db
    .select({ avatarId: users.avatarId, email: users.email, phone: users.phone, phoneVerifiedAt: users.phoneVerifiedAt })
    .from(users)
    .where(eq(users.id, uid));
  if (u.avatarId) await ctx.db.delete(media).where(eq(media.id, u.avatarId));
  await ctx.db.update(trips).set({ ticketProofId: null }).where(eq(trips.ownerId, uid));
  await ctx.db.delete(media).where(and(eq(media.ownerId, uid), eq(media.kind, 'ticket')));
  await ctx.db
    .update(orders)
    .set({ recipientName: 'Dihapus', recipientPhone: '-', recipientAddress: '-', note: null, paymentNote: null })
    .where(eq(orders.buyerId, uid));
  await ctx.db
    .update(trips)
    .set({ status: sql`case when ${trips.status} = 'open' then 'closed'::trip_status else ${trips.status} end`, removedAt: now, removedReason: 'Akun dihapus', updatedAt: now })
    .where(and(eq(trips.ownerId, uid), isNull(trips.removedAt)));
  await ctx.db
    .update(users)
    .set({
      name: 'Akun dihapus',
      email: null,
      emailVerifiedAt: null,
      phone: null,
      phoneVerifiedAt: null,
      city: null,
      bio: null,
      avatarId: null,
      mode: 'client',
      deletedAt: now,
    })
    .where(eq(users.id, uid));
  // Sign-in links are kept by address, not by user (they are sent before anyone is signed in).
  await ctx.db.delete(loginTokens).where(
    or(
      eq(loginTokens.userId, uid),
      u.email ? and(eq(loginTokens.channel, 'email'), eq(loginTokens.target, u.email)) : undefined,
      u.phone && u.phoneVerifiedAt ? and(eq(loginTokens.channel, 'phone'), eq(loginTokens.target, u.phone)) : undefined,
    ),
  );
  await ctx.db.delete(savedTrips).where(eq(savedTrips.userId, uid));
  await ctx.db.delete(notifications).where(eq(notifications.userId, uid));
  await endAllSessions(ctx.db, uid);
  await ctx.audit('account.deleted', { type: 'user', id: uid });
}

// ── Saved listings (kept) ──────────────────────────────────────────────────────────────────────

export async function toggleSaved(ctx: Ctx, tripId: string) {
  const [t] = await ctx.db.select({ id: trips.id, status: trips.status, removedAt: trips.removedAt }).from(trips).where(eq(trips.id, tripId));
  if (!t || t.status === 'draft' || t.removedAt) throw new HttpError(404, 'Tidak ditemukan.');
  const gone = await ctx.db
    .delete(savedTrips)
    .where(and(eq(savedTrips.userId, ctx.user.id), eq(savedTrips.tripId, tripId)))
    .returning({ tripId: savedTrips.tripId });
  if (gone.length) return { saved: false };
  await ctx.db.insert(savedTrips).values({ userId: ctx.user.id, tripId });
  return { saved: true };
}

// ── Bell ───────────────────────────────────────────────────────────────────────────────────────

export async function myNotifications(db: DbOrTx, user: SessionUser) {
  const list = await db
    .select({ id: notifications.id, title: notifications.title, body: notifications.body, link: notifications.link, readAt: notifications.readAt, createdAt: notifications.createdAt })
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(20);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
  return { list, unread: n };
}

/** Marks the given notifications (or all) read. Only the user's own rows can match. */
export async function markNotificationsRead(ctx: Ctx, ids?: string[]) {
  await ctx.db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, ctx.user.id), isNull(notifications.readAt), ids ? inArray(notifications.id, ids) : undefined));
}

// ── Trust facts (public numbers only) ──────────────────────────────────────────────────────────

export async function trustFacts(db: DbOrTx, userId: string) {
  const [u] = await db.select({ phoneVerifiedAt: users.phoneVerifiedAt, createdAt: users.createdAt, deletedAt: users.deletedAt }).from(users).where(eq(users.id, userId));
  if (!u || u.deletedAt) return null;
  const [r] = await db
    .select({ avg: sql<number | null>`avg(${orders.rating})::float`, n: sql<number>`count(${orders.rating})::int`, done: sql<number>`count(*)::int` })
    .from(orders)
    .innerJoin(trips, eq(trips.id, orders.tripId))
    .where(and(eq(trips.ownerId, userId), eq(orders.status, 'delivered')));
  const [t] = await db
    .select({
      verified: sql<number>`count(*) filter (where ${trips.ticketStatus} = 'approved')::int`,
      removed: sql<number>`count(*) filter (where ${trips.removedAt} is not null and ${trips.removedReason} is distinct from 'Akun dihapus')::int`,
    })
    .from(trips)
    .where(eq(trips.ownerId, userId));
  const tripIds = db.select({ id: trips.id }).from(trips).where(eq(trips.ownerId, userId));
  const [rep] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(reports)
    .where(and(eq(reports.status, 'open'), or(and(eq(reports.targetType, 'user'), eq(reports.targetId, userId)), and(eq(reports.targetType, 'trip'), inArray(reports.targetId, tripIds)))));
  return {
    phoneVerified: !!u.phoneVerifiedAt,
    ratingAvg: r.avg == null ? null : Math.round(r.avg * 10) / 10,
    ratingCount: r.n,
    completedOrders: r.done,
    verifiedTrips: t.verified,
    memberSince: u.createdAt,
    removedListings: t.removed,
    openReports: rep.n,
  };
}

// ── Ticket proof (kept): the provider uploads, the admin reviews (src/backend/admin) ──────────

/** Saves a ticket or boarding pass for the provider's own trip and queues it for review. Not a guarantee (terms 2). */
export async function uploadTicket(ctx: Ctx, tripId: string, image: string) {
  const trip = await ownTrip(ctx.db, ctx.user, tripId);
  if (trip.removedAt) throw new UserError('Trip ini dihapus oleh admin.');
  if (trip.status === 'completed') throw new UserError('Trip sudah selesai.');
  if (trip.ticketProofId) await ctx.db.delete(media).where(and(eq(media.id, trip.ticketProofId), eq(media.ownerId, ctx.user.id)));
  const proofId = await saveMedia(ctx.db, ctx.user.id, 'ticket', image);
  await ctx.db
    .update(trips)
    .set({ ticketProofId: proofId, ticketStatus: 'pending', ticketNote: null, ticketReviewedAt: null, ticketReviewedBy: null, updatedAt: new Date() })
    .where(eq(trips.id, trip.id));
}

export async function ticketStatus(db: DbOrTx, user: SessionUser, tripId: string) {
  const trip = await ownTrip(db, user, tripId);
  return { status: trip.ticketStatus, note: trip.ticketNote, proofUrl: mediaUrl(trip.ticketProofId), reviewedAt: trip.ticketReviewedAt };
}

export { profileInput, paymentInput };

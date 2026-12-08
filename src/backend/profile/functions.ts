/**
 * Server functions for the user's own account, saved listings, the bell and public trust numbers. Rules live in
 * ./service.ts; server modules are imported inside handlers so nothing server-side reaches the browser.
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { email, id, imageDataUrl } from '../input';
import { paymentInput, profileInput } from './service';

export const myProfileFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireUser } = await import('../action');
  const { getDb } = await import('../db/client');
  const { myProfile } = await import('./service');
  return myProfile(getDb(), await requireUser());
});

export const updateProfileFn = createServerFn({ method: 'POST' })
  .validator(profileInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { updateProfile } = await import('./service');
    return userAction({}, (ctx) => updateProfile(ctx, data));
  });

/** Sends a confirmation link to the new address; the email changes only when it is opened. */
export const requestEmailChangeFn = createServerFn({ method: 'POST' })
  .validator(z.object({ email }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { requestEmailChange } = await import('./service');
    return userAction({ rate: 'signIn' }, (ctx) => requestEmailChange(ctx, data.email));
  });

/** Opened from the link in the new mailbox, on any device: the token itself is the proof. */
export const confirmEmailChangeFn = createServerFn({ method: 'POST' })
  .validator(z.object({ token: z.string().max(200) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { clientIp } = await import('../action');
    const { hit } = await import('../rateLimit');
    const { safe } = await import('../errors');
    const { confirmEmailChange } = await import('./service');
    const ip = clientIp();
    await hit('signIn', [ip && `ip:${ip}`]);
    return safe(() => getDb().transaction((tx) => confirmEmailChange(tx, data.token)));
  });

export const savePaymentDetailsFn = createServerFn({ method: 'POST' })
  .validator(paymentInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { savePaymentDetails } = await import('./service');
    return userAction({}, async (ctx) => {
      const r = await savePaymentDetails(ctx, data);
      return { effectiveAt: r.effectiveAt.toISOString(), immediate: r.immediate };
    });
  });

export const applyPaymentToOpenOrdersFn = createServerFn({ method: 'POST' }).handler(async () => {
  const { userAction } = await import('../action');
  const { applyPaymentToOpenOrders } = await import('./service');
  return userAction({}, (ctx) => applyPaymentToOpenOrders(ctx));
});

export const deleteAccountFn = createServerFn({ method: 'POST' })
  .validator(z.object({ confirm: z.literal('HAPUS') }))
  .handler(async () => {
    const { userAction } = await import('../action');
    const { deleteAccount } = await import('./service');
    const { destroySession } = await import('../auth/session');
    const out = await userAction({}, (ctx) => deleteAccount(ctx));
    if (out.ok) await destroySession();
    return out;
  });

// ── Saved listings ─────────────────────────────────────────────────────────────────────────────

export const toggleSavedFn = createServerFn({ method: 'POST' })
  .validator(z.object({ tripId: id }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { toggleSaved } = await import('./service');
    return userAction({}, (ctx) => toggleSaved(ctx, data.tripId));
  });

/** Ids of the trips the signed-in user saved (empty when signed out), for the heart buttons. */
export const savedIdsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getSessionUser } = await import('../auth/session');
  const { getDb } = await import('../db/client');
  const { savedTrips } = await import('../db/schema');
  const { eq } = await import('drizzle-orm');
  const user = await getSessionUser();
  if (!user) return [] as string[];
  const rows = await getDb().select({ tripId: savedTrips.tripId }).from(savedTrips).where(eq(savedTrips.userId, user.id));
  return rows.map((r) => r.tripId);
});

/** The saved listings, as anyone may see them (removed and draft trips drop out). */
export const mySavedFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireUser } = await import('../action');
  const { getDb } = await import('../db/client');
  const { savedTrips, trips } = await import('../db/schema');
  const { and, desc, eq, isNull, ne } = await import('drizzle-orm');
  const { publicTrip, providerCard } = await import('../views');
  const user = await requireUser();
  const db = getDb();
  const rows = await db
    .select({ trip: trips })
    .from(savedTrips)
    .innerJoin(trips, eq(trips.id, savedTrips.tripId))
    .where(and(eq(savedTrips.userId, user.id), isNull(trips.removedAt), ne(trips.status, 'draft')))
    .orderBy(desc(savedTrips.createdAt));
  const out = [];
  for (const r of rows) out.push({ trip: await publicTrip(db, r.trip), provider: await providerCard(db, r.trip.ownerId) });
  return out;
});

// ── Bell ───────────────────────────────────────────────────────────────────────────────────────

export const myNotificationsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getSessionUser } = await import('../auth/session');
  const { getDb } = await import('../db/client');
  const { myNotifications } = await import('./service');
  const user = await getSessionUser();
  if (!user) return { list: [], unread: 0 };
  return myNotifications(getDb(), user);
});

export const markNotificationsReadFn = createServerFn({ method: 'POST' })
  .validator(z.object({ ids: z.array(id).max(100).optional() }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { markNotificationsRead } = await import('./service');
    return userAction({}, (ctx) => markNotificationsRead(ctx, data.ids));
  });

// ── Public trust numbers and texts ─────────────────────────────────────────────────────────────

/** The numbers behind a person's trust score: counts only, nothing personal. */
export const trustFn = createServerFn({ method: 'GET' })
  .validator(z.object({ userId: id }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { trustFacts } = await import('./service');
    return trustFacts(getDb(), data.userId);
  });

// ── Ticket proof ───────────────────────────────────────────────────────────────────────────────

export const uploadTicketFn = createServerFn({ method: 'POST' })
  .validator(z.object({ tripId: id, image: imageDataUrl }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { uploadTicket } = await import('./service');
    return userAction({}, (ctx) => uploadTicket(ctx, data.tripId, data.image));
  });

export const ticketStatusFn = createServerFn({ method: 'GET' })
  .validator(z.object({ tripId: id }))
  .handler(async ({ data }) => {
    const { requireUser } = await import('../action');
    const { getDb } = await import('../db/client');
    const { ticketStatus } = await import('./service');
    return ticketStatus(getDb(), await requireUser(), data.tripId);
  });

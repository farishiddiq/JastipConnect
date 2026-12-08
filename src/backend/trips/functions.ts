/**
 * Trip server functions. Public reads go through src/backend/views.ts (no private fields); writes go through
 * userAction and src/backend/trips/service.ts. Server modules are imported inside handlers (not bundled to the browser).
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { id } from '../input';
import { itemInput, itemUpdateInput, tripInput } from './service';

/** The public trip page behind the clean link /t/<code> (4.3). Counts a view (4.13), without who viewed. */
export const getTripByCodeFn = createServerFn({ method: 'GET' })
  .validator(z.object({ code: z.string().regex(/^[A-Z0-9x]{4,12}$/i), view: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { trips } = await import('../db/schema');
    const { eq, sql } = await import('drizzle-orm');
    const { publicTrip, providerCard } = await import('../views');
    const { getSessionUser } = await import('../auth/session');
    const { track } = await import('../audit');
    const { env } = await import('../env');
    const db = getDb();
    const [trip] = await db.select().from(trips).where(eq(trips.code, data.code.toUpperCase()));
    const me = await getSessionUser();
    // Drafts and removed trips are visible to their owner only.
    if (!trip || ((trip.status === 'draft' || trip.removedAt) && trip.ownerId !== me?.id)) return null;
    if (data.view && trip.ownerId !== me?.id) {
      await db.update(trips).set({ viewCount: sql`${trips.viewCount} + 1` }).where(eq(trips.id, trip.id));
      await track(db, 'listing_viewed', trip.id);
    }
    // siteUrl: the absolute address for the WhatsApp preview card (og:url, og:image), rendered on the server.
    return { trip: await publicTrip(db, trip), provider: await providerCard(db, trip.ownerId), mine: trip.ownerId === me?.id, siteUrl: env.appUrl() };
  });

/** A provider's public profile behind /p/<id> (4.3): the public card and their open trips. Null when unknown. */
export const getProviderFn = createServerFn({ method: 'GET' })
  .validator(z.object({ userId: id }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { providerProfile } = await import('../views');
    const { env } = await import('../env');
    const profile = await providerProfile(getDb(), data.userId);
    return profile && { ...profile, siteUrl: env.appUrl() };
  });

const searchInput = z.object({
  kind: z.enum(['bagasi', 'barang']).optional(),
  q: z.string().trim().max(80).optional(),
  origin: z.string().trim().max(60).optional(),
  destination: z.string().trim().max(60).optional(),
  minKg: z.number().min(0).max(1000).optional(),
  limit: z.number().int().min(1).max(60).default(30),
});

/** Open trips, soonest departure first; boosted trips first while paid plans are on. */
export const searchTripsFn = createServerFn({ method: 'GET' })
  .validator(searchInput)
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { trips } = await import('../db/schema');
    const { and, asc, eq, gte, ilike, isNull, or } = await import('drizzle-orm');
    const { publicTrip, providerCard } = await import('../views');
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const like = (s: string) => `%${s.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    const rows = await db
      .select()
      .from(trips)
      .where(
        and(
          eq(trips.status, 'open'),
          isNull(trips.removedAt),
          gte(trips.deadline, today),
          data.kind ? eq(trips.kind, data.kind) : undefined,
          data.origin ? ilike(trips.originCity, like(data.origin)) : undefined,
          data.destination ? ilike(trips.destinationCity, like(data.destination)) : undefined,
          data.q ? or(ilike(trips.title, like(data.q)), ilike(trips.originCity, like(data.q)), ilike(trips.destinationCity, like(data.q))) : undefined,
        ),
      )
      .orderBy(asc(trips.departureDate))
      .limit(data.limit);
    const out = [];
    for (const t of rows) {
      const view = await publicTrip(db, t);
      if (data.minKg && view.kg && view.kg.left < data.minKg) continue;
      out.push({ trip: view, provider: await providerCard(db, t.ownerId) });
    }
    return out.sort((a, b) => Number(!!b.trip.featuredUntil) - Number(!!a.trip.featuredUntil));
  });

/** The signed-in provider's trips, every status. */
export const myTripsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireUser } = await import('../action');
  const { getDb } = await import('../db/client');
  const { trips } = await import('../db/schema');
  const { desc, eq } = await import('drizzle-orm');
  const { publicTrip } = await import('../views');
  const user = await requireUser();
  const db = getDb();
  const rows = await db.select().from(trips).where(eq(trips.ownerId, user.id)).orderBy(desc(trips.createdAt));
  return Promise.all(rows.map(async (t) => ({ ...(await publicTrip(db, t)), removedAt: t.removedAt, removedReason: t.removedReason, ticketStatus: t.ticketStatus })));
});

export const createTripFn = createServerFn({ method: 'POST' })
  .validator(tripInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { createTrip } = await import('./service');
    return userAction({}, (ctx) => createTrip(ctx, data));
  });

export const updateTripFn = createServerFn({ method: 'POST' })
  .validator(z.object({ tripId: id, trip: tripInput }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { updateTrip } = await import('./service');
    const { kgLeftForTrip } = await import('../orders/service');
    const { ownTrip } = await import('../access');
    return userAction({}, async (ctx) => {
      const trip = await ownTrip(ctx.db, ctx.user, data.tripId);
      const kg = await kgLeftForTrip(ctx.db, trip);
      await updateTrip(ctx, data.tripId, data.trip, kg.accepted + kg.held);
    });
  });

// Written out one by one: the server-function compiler only strips handlers declared at the top level, so a
// factory left `await import('../action')` in the browser bundle and broke `npm run build`.
const tripOnly = z.object({ tripId: id });

export const publishTripFn = createServerFn({ method: 'POST' })
  .validator(tripOnly)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { publishTrip } = await import('./service');
    return userAction({}, (ctx) => publishTrip(ctx, data.tripId));
  });

export const closeTripFn = createServerFn({ method: 'POST' })
  .validator(tripOnly)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { closeTrip } = await import('./service');
    return userAction({}, (ctx) => closeTrip(ctx, data.tripId));
  });

export const completeTripFn = createServerFn({ method: 'POST' })
  .validator(tripOnly)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { completeTrip } = await import('./service');
    return userAction({}, (ctx) => completeTrip(ctx, data.tripId));
  });

export const addItemsFn = createServerFn({ method: 'POST' })
  .validator(z.object({ tripId: id, items: z.array(itemInput).min(1).max(20) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { addItems } = await import('./service');
    return userAction({}, async (ctx) => ({ itemIds: await addItems(ctx, data.tripId, data.items) }));
  });

/** Edits one item: owner only (ownTrip); the category pair is checked against the setting. */
export const updateItemFn = createServerFn({ method: 'POST' })
  .validator(z.object({ itemId: id, item: itemUpdateInput }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { updateItem } = await import('./service');
    return userAction({}, (ctx) => updateItem(ctx, data.itemId, data.item));
  });

export const removeItemFn = createServerFn({ method: 'POST' })
  .validator(z.object({ itemId: id }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { removeItem } = await import('./service');
    return userAction({}, (ctx) => removeItem(ctx, data.itemId));
  });

/** The category list and the texts screens need, from settings (2.2: never fixed text in the screens). */
export const catalogFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getDb } = await import('../db/client');
  const { getSetting, getTexts } = await import('../settings');
  const db = getDb();
  return {
    categories: await getSetting(db, 'categories'),
    paidPlansEnabled: await getSetting(db, 'paidPlansEnabled'),
    holdHours: await getSetting(db, 'holdHours'),
    texts: await getTexts(db, [
      'safety_reminder',
      'prohibited_items',
      'customs_warning',
      'payment_note_provider',
      'payment_note_buyer',
      'no_money_handled',
      'report_thanks',
      'free_limit',
      'how_it_works',
      'barang_not_reserved',
    ] as const),
  };
});

/** Records a share tap (4.13). */
export const shareClickedFn = createServerFn({ method: 'POST' })
  .validator(z.object({ tripId: id }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { track } = await import('../audit');
    await track(getDb(), 'share_clicked', data.tripId);
    return { ok: true as const };
  });

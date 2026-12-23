/**
 * Statistics of a provider's own trips and orders, part of Jastiper Pro (src/lib/domain/plans.ts). Counted from the
 * usage events (event, trip and day; never who, backlog 4.13) and the provider's orders. The provider's own visits are
 * not counted as views. A day is the database's day, as in `usage_events.day`.
 */
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { activePurchase } from '@/lib/domain/plans';
import type { SessionUser } from '../auth/session';
import type { DbOrTx } from '../db/client';
import { items, orders, purchases, trips, usageEvents } from '../db/schema';
import { getSetting } from '../settings';

export type ProviderStats = NonNullable<Awaited<ReturnType<typeof providerStats>>>;

const addDays = (key: string, n: number) => new Date(Date.parse(key) + n * 86_400_000).toISOString().slice(0, 10);

function median(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** Null unless the user has Pro now and paid plans are on. */
export async function providerStats(db: DbOrTx, user: SessionUser, days: number) {
  if (!(await getSetting(db, 'paidPlansEnabled'))) return null;
  const mine = await db.select().from(purchases).where(eq(purchases.userId, user.id));
  if (!activePurchase(mine, user.id, 'pro')) return null;

  const own = await db
    .select({ id: trips.id, title: trips.title, status: trips.status, currency: trips.currency, today: sql<string>`current_date::text` })
    .from(trips)
    .where(eq(trips.ownerId, user.id));
  const ids = own.map((t) => t.id);
  const today = own[0]?.today ?? new Date().toISOString().slice(0, 10);
  const from = addDays(today, 1 - days);
  const before = addDays(from, -days);

  const events = ids.length
    ? await db
        .select({ tripId: usageEvents.tripId, name: usageEvents.name, day: usageEvents.day, n: sql<number>`count(*)::int` })
        .from(usageEvents)
        .where(and(gte(usageEvents.day, before), inArray(usageEvents.tripId, ids), inArray(usageEvents.name, ['listing_viewed', 'share_clicked'])))
        .groupBy(usageEvents.tripId, usageEvents.name, usageEvents.day)
    : [];
  const rows = ids.length
    ? await db
        .select({
          tripId: orders.tripId,
          status: orders.status,
          day: sql<string>`${orders.createdAt}::date::text`,
          paidDay: sql<string | null>`${orders.paidAt}::date::text`,
          createdAt: orders.createdAt,
          acceptedAt: orders.acceptedAt,
          closedAt: orders.closedAt,
          paymentStatus: orders.paymentStatus,
          amountDue: orders.amountDue,
          currency: orders.currency,
          contents: orders.contents,
          itemCategory: items.category,
        })
        .from(orders)
        .leftJoin(items, eq(items.id, orders.itemId))
        .where(inArray(orders.tripId, ids))
    : [];

  const views = events.filter((e) => e.name === 'listing_viewed');
  const nowViews = views.filter((e) => e.day >= from);
  const shares = events.filter((e) => e.name === 'share_clicked' && e.day >= from);
  const total = (list: { n: number }[]) => list.reduce((s, e) => s + e.n, 0);
  // Requests sent in the period, and what became of them until now.
  const requests = rows.filter((o) => o.day >= from);
  // Money recorded as paid in the period, also for older requests. Orders that ended without delivery are left out.
  const paid = rows.filter((o) => o.paymentStatus === 'paid' && o.paidDay && o.paidDay >= from && !['declined', 'cancelled', 'expired'].includes(o.status));

  const paidByCurrency = new Map<string, number>();
  for (const o of paid) paidByCurrency.set(o.currency, (paidByCurrency.get(o.currency) ?? 0) + (o.amountDue ?? 0));

  const categories = new Map<string, number>();
  for (const o of requests)
    for (const key of o.contents ?? (o.itemCategory ? [o.itemCategory] : [])) categories.set(key, (categories.get(key) ?? 0) + 1);

  const answers = requests
    .map((o) => o.acceptedAt ?? (o.status === 'declined' ? o.closedAt : null))
    .flatMap((at, i) => (at ? [(at.getTime() - requests[i].createdAt.getTime()) / 60_000] : []));
  const count = (status: string) => requests.filter((o) => o.status === status).length;

  return {
    days,
    views: total(nowViews),
    viewsBefore: total(views) - total(nowViews),
    shares: total(shares),
    requests: requests.length,
    requestsBefore: rows.filter((o) => o.day >= before && o.day < from).length,
    accepted: requests.filter((o) => o.acceptedAt).length,
    delivered: count('delivered'),
    declined: count('declined'),
    cancelled: count('cancelled'),
    expired: count('expired'),
    /** Median minutes from a request to the provider's yes or no. */
    answerMinutes: median(answers),
    paid: [...paidByCurrency].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 })).sort((a, b) => b.amount - a.amount),
    perDay: Array.from({ length: days }, (_, i) => {
      const day = addDays(from, i);
      return { day, views: total(nowViews.filter((e) => e.day === day)), requests: requests.filter((o) => o.day === day).length };
    }),
    perTrip: own
      .map((t) => {
        const r = requests.filter((o) => o.tripId === t.id);
        const p = paid.filter((o) => o.tripId === t.id);
        return {
          id: t.id,
          title: t.title,
          currency: t.currency,
          views: total(nowViews.filter((e) => e.tripId === t.id)),
          shares: total(shares.filter((e) => e.tripId === t.id)),
          requests: r.length,
          accepted: r.filter((o) => o.acceptedAt).length,
          paid: Math.round(p.reduce((s, o) => s + (o.amountDue ?? 0), 0) * 100) / 100,
          open: t.status === 'open',
        };
      })
      .filter((t) => t.open || t.views || t.requests || t.paid)
      .sort((a, b) => b.views - a.views || b.requests - a.requests),
    categories: [...categories].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n).slice(0, 5),
  };
}

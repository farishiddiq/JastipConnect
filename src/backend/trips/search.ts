/**
 * Browsing open trips (backlog 1.1). Soonest departure first; while paid plans are on, boosted trips and then trips of
 * promoted providers come first, as the pricing page says. The screens label both.
 */
import { and, asc, desc, eq, gte, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '../db/client';
import { items, purchases, trips } from '../db/schema';
import { getSetting } from '../settings';
import { providerCard, publicTrip } from '../views';

export const searchInput = z.object({
  kind: z.enum(['bagasi', 'barang']).optional(),
  q: z.string().trim().max(80).optional(),
  origin: z.string().trim().max(60).optional(),
  destination: z.string().trim().max(60).optional(),
  minKg: z.number().min(0).max(1000).optional(),
  limit: z.number().int().min(1).max(60).default(30),
});

const like = (s: string) => `%${s.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
const running = (kind: 'boost' | 'promoted', of: SQL) =>
  sql`exists (select 1 from ${purchases} where ${purchases.kind} = ${kind} and ${of} and (${purchases.expiresAt} is null or ${purchases.expiresAt} > now()))`;

export async function searchTrips(db: DbOrTx, data: z.output<typeof searchInput>) {
  const today = new Date().toISOString().slice(0, 10);
  const paid = await getSetting(db, 'paidPlansEnabled');
  const q = data.q && like(data.q);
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
        q
          ? or(
              ilike(trips.title, q),
              ilike(trips.originCity, q),
              ilike(trips.destinationCity, q),
              sql`exists (select 1 from ${items} where ${items.tripId} = ${trips.id} and ${items.removedAt} is null and ${items.title} ilike ${q})`,
            )
          : undefined,
      ),
    )
    .orderBy(
      ...(paid ? [desc(running('boost', sql`${purchases.tripId} = ${trips.id}`)), desc(running('promoted', sql`${purchases.userId} = ${trips.ownerId}`))] : []),
      asc(trips.departureDate),
    )
    .limit(data.limit);
  const out = [];
  for (const t of rows) {
    const view = await publicTrip(db, t);
    if (data.minKg && view.kg && view.kg.left < data.minKg) continue;
    out.push({ trip: view, provider: await providerCard(db, t.ownerId) });
  }
  return out;
}

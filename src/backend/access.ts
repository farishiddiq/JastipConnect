/**
 * Row access (backlog 1.1, 1.7: a user can only read and change their own data and the orders of their own trips,
 * checked on the server). A row the user may not see is reported as not found, so ids cannot be probed.
 * The `lock` variants take FOR UPDATE, so two requests on the same trip or order run one after the other.
 */
import { and, eq } from 'drizzle-orm';
import type { SessionUser } from './auth/session';
import type { DbOrTx } from './db/client';
import { orders, trips } from './db/schema';
import { HttpError } from './errors';

const notFound = () => new HttpError(404, 'Tidak ditemukan.');

/** A trip the user owns, locked for the rest of the transaction. */
export async function ownTrip(db: DbOrTx, user: SessionUser, tripId: string) {
  const [trip] = await db
    .select()
    .from(trips)
    .where(and(eq(trips.id, tripId), eq(trips.ownerId, user.id)))
    .for('update');
  if (!trip) throw notFound();
  return trip;
}

/**
 * Any trip, locked (to count kg left before adding a request). Removed trips are not found, except for work on orders
 * that already exist (`allowRemoved`): the admin takes down the listing, not the agreements made on it.
 */
export async function lockTrip(db: DbOrTx, tripId: string, opts: { allowRemoved?: boolean } = {}) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).for('update');
  if (!trip || (trip.removedAt && !opts.allowRemoved)) throw notFound();
  return trip;
}

export type Party = 'buyer' | 'provider' | 'admin';

/**
 * An order with its trip, for its buyer or the trip's provider (the admin may read, for reports).
 * `lock` takes the trip row first, then the order, always in that order, so concurrent actions cannot deadlock.
 */
export async function orderFor(db: DbOrTx, user: SessionUser, orderId: string, opts: { lock?: boolean; allowAdmin?: boolean } = {}) {
  const [row] = await db
    .select({ order: orders, trip: trips })
    .from(orders)
    .innerJoin(trips, eq(trips.id, orders.tripId))
    .where(eq(orders.id, orderId));
  if (!row) throw notFound();
  const party: Party | null =
    row.order.buyerId === user.id ? 'buyer' : row.trip.ownerId === user.id ? 'provider' : opts.allowAdmin && user.role === 'admin' ? 'admin' : null;
  if (!party) throw notFound();
  if (!opts.lock) return { ...row, party };
  const trip = await lockTrip(db, row.trip.id, { allowRemoved: true });
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).for('update');
  return { order, trip, party };
}

/** Throws 404 unless the user is this party of the order. */
export function requireParty(party: Party, ...allowed: Party[]) {
  if (!allowed.includes(party)) throw notFound();
}

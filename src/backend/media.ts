/**
 * Stores and serves pictures and item videos (schema: media). Public kinds (trip, item, item_video) are served to
 * anyone; 'ticket' to its owner and the admin; order pictures (handover, receipt, purchase, payment_proof) only to
 * that order's buyer and provider. Always with the stored, allow-listed type and nosniff, never as HTML.
 */
import { eq } from 'drizzle-orm';
import type { SessionUser } from './auth/session';
import type { DbOrTx } from './db/client';
import { media, orders, trips } from './db/schema';
import { decodeDataUrl } from './input';

type MediaKind = (typeof media.$inferInsert)['kind'];
const PUBLIC: MediaKind[] = ['trip', 'item', 'item_video'];

/** Saves a data URL already checked by `imageDataUrl` / `videoDataUrl` (src/backend/input.ts). */
export async function saveMedia(db: DbOrTx, ownerId: string, kind: MediaKind, dataUrl: string, orderId?: string) {
  const { mime, data } = decodeDataUrl(dataUrl);
  const [row] = await db.insert(media).values({ ownerId, kind, mime, data, orderId }).returning({ id: media.id });
  return row.id;
}

export async function readMedia(db: DbOrTx, id: string, user: SessionUser | null) {
  const [m] = await db.select().from(media).where(eq(media.id, id));
  if (!m) return null;
  if (PUBLIC.includes(m.kind)) return m;
  if (!user) return null;
  if (m.kind === 'ticket') return m.ownerId === user.id || user.role === 'admin' ? m : null;
  if (!m.orderId) return null;
  const [o] = await db
    .select({ buyerId: orders.buyerId, ownerId: trips.ownerId })
    .from(orders)
    .innerJoin(trips, eq(trips.id, orders.tripId))
    .where(eq(orders.id, m.orderId));
  if (!o) return null;
  return o.buyerId === user.id || o.ownerId === user.id || user.role === 'admin' ? m : null;
}

/** The URL screens use for a media id. */
export const mediaUrl = (id: string | null | undefined) => (id ? `/media/${id}` : null);

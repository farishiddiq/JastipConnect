import type { DbOrTx } from './db/client';
import { auditLog, usageEvents } from './db/schema';

/** Records an admin or security-relevant action (blocks, removals, payment-detail changes, settings). */
export async function audit(
  db: DbOrTx,
  actorId: string | null,
  action: string,
  target?: { type: string; id: string },
  data?: Record<string, unknown>,
) {
  await db.insert(auditLog).values({ actorId, action, targetType: target?.type, targetId: target?.id, data });
}

export const USAGE_EVENTS = [
  'sign_up',
  'trip_created',
  'listing_viewed',
  'share_clicked',
  'request_created',
  'request_accepted',
  'order_delivered',
] as const;
export type UsageEvent = (typeof USAGE_EVENTS)[number];

/** Counts a usage event (backlog 4.13). Never pass anything about the person: only the event, the trip and the day. */
export async function track(db: DbOrTx, name: UsageEvent, tripId?: string | null) {
  await db.insert(usageEvents).values({ name, tripId: tripId ?? null });
}

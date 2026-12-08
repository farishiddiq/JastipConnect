/**
 * What a provider must have before publishing a trip (backlog 1.4, 1.6): a verified phone, the current terms
 * accepted, and payment details on file. Checked on the server when a trip is published.
 */
import { and, desc, eq, lte } from 'drizzle-orm';
import type { DbOrTx } from '../db/client';
import { paymentDetails } from '../db/schema';
import { getText } from '../settings';
import type { SessionUser } from './session';

export type ProviderGap = 'phone' | 'terms' | 'payment';

export async function providerGaps(db: DbOrTx, user: SessionUser): Promise<ProviderGap[]> {
  const gaps: ProviderGap[] = [];
  if (!user.phoneVerifiedAt) gaps.push('phone');
  const terms = await getText(db, 'terms');
  if (user.termsVersion == null || user.termsVersion < terms.version) gaps.push('terms');
  const [pd] = await db.select({ id: paymentDetails.id }).from(paymentDetails).where(eq(paymentDetails.userId, user.id)).limit(1);
  if (!pd) gaps.push('payment');
  return gaps;
}

/** The payment details in force now for new orders: the latest whose delay has passed (backlog 4.10). */
export async function currentPaymentDetails(db: DbOrTx, userId: string, now = new Date()) {
  const [row] = await db
    .select()
    .from(paymentDetails)
    .where(and(eq(paymentDetails.userId, userId), lte(paymentDetails.effectiveAt, now)))
    .orderBy(desc(paymentDetails.effectiveAt))
    .limit(1);
  return row ?? null;
}

/**
 * Paid plans (kept, ADR 0005): shown only while the `paidPlansEnabled` setting is on. Checkout is a simulation until
 * a payment provider is chosen (open conflict 1 in docs/go-live-plan.md): it records a purchase only on the test site
 * (DEMO_MODE); on the live site buying is refused on the server whatever the browser sends.
 * Also the partnership enquiry form on the pricing page.
 */
import { and, count, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { activePurchase, featuredUntil, nextExpiry, PLANS, slotCredits, type PlanKind } from '@/lib/domain/plans';
import type { Ctx } from '../action';
import { ownTrip } from '../access';
import type { SessionUser } from '../auth/session';
import type { DbOrTx } from '../db/client';
import { partnerLeads, purchases, trips } from '../db/schema';
import { env } from '../env';
import { UserError } from '../errors';
import { id, optStr, str } from '../input';
import { getSetting } from '../settings';

export const purchaseInput = z.object({
  kind: z.enum(['boost', 'nff_single', 'nff_block', 'pro', 'promoted']),
  method: z.enum(['qris', 'va', 'card']),
  tripId: id.optional(),
});

export async function purchasePlan(ctx: Ctx, input: z.output<typeof purchaseInput>) {
  if (!(await getSetting(ctx.db, 'paidPlansEnabled'))) throw new UserError('Paket berbayar belum tersedia.', 'plans_off');
  if (!env.demoMode()) throw new UserError('Pembayaran belum tersedia. Paket bisa dibeli setelah metode pembayaran resmi dipasang.', 'no_payment_provider');
  const plan = PLANS[input.kind];
  let tripId: string | null = null;
  if (plan.needsListing) {
    if (!input.tripId) throw new UserError('Pilih trip yang ingin di-boost.');
    const trip = await ownTrip(ctx.db, ctx.user, input.tripId);
    if (trip.status !== 'open' || trip.removedAt) throw new UserError('Hanya trip yang sedang buka yang bisa di-boost.');
    tripId = trip.id;
  }
  const mine = await ctx.db.select().from(purchases).where(eq(purchases.userId, ctx.user.id));
  const expiresAt = nextExpiry(mine, ctx.user.id, input.kind, tripId ?? undefined) ?? null;
  const [row] = await ctx.db
    .insert(purchases)
    .values({ userId: ctx.user.id, kind: input.kind, tripId, amountIdr: plan.priceIdr, method: input.method, credits: plan.credits ?? null, expiresAt })
    .returning({ id: purchases.id });
  await ctx.audit('plan.purchased', { type: 'purchase', id: row.id }, { kind: input.kind, amountIdr: plan.priceIdr, simulated: true });
  return { expiresAt: expiresAt?.toISOString() ?? null, credits: plan.credits ?? null };
}

/** The provider's plan state for the pricing page and the promote panel. */
export async function myPlan(db: DbOrTx, user: SessionUser, tripId?: string) {
  const enabled = await getSetting(db, 'paidPlansEnabled');
  const mine = await db.select().from(purchases).where(eq(purchases.userId, user.id));
  const [{ n: used }] = await db.select({ n: count() }).from(trips).where(and(eq(trips.ownerId, user.id), eq(trips.paidSlot, true)));
  const [{ n: openFree }] = await db
    .select({ n: count() })
    .from(trips)
    .where(and(eq(trips.ownerId, user.id), eq(trips.status, 'open'), eq(trips.paidSlot, false), isNull(trips.removedAt)));
  const boosts = tripId ? await db.select().from(purchases).where(and(eq(purchases.kind, 'boost'), eq(purchases.tripId, tripId))) : [];
  const openTrips = await db
    .select({ id: trips.id, title: trips.title, code: trips.code })
    .from(trips)
    .where(and(eq(trips.ownerId, user.id), eq(trips.status, 'open'), isNull(trips.removedAt)));
  return {
    enabled,
    demoMode: env.demoMode(),
    proUntil: activePurchase(mine, user.id, 'pro')?.expiresAt ?? null,
    promotedUntil: activePurchase(mine, user.id, 'promoted')?.expiresAt ?? null,
    credits: slotCredits(mine, used, user.id),
    openFreeTrips: openFree,
    freeActiveTrips: await getSetting(db, 'freeActiveTrips'),
    featuredUntil: tripId ? (featuredUntil(boosts, tripId) ?? null) : null,
    openTrips,
    history: mine
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((p) => ({ id: p.id, kind: p.kind as PlanKind, amountIdr: p.amountIdr, method: p.method, createdAt: p.createdAt, expiresAt: p.expiresAt, credits: p.credits })),
  };
}

export const leadInput = z.object({ company: str(120), contactName: str(80), contact: str(120), message: optStr(1500) });

export async function createLead(db: DbOrTx, input: z.output<typeof leadInput>, userId: string | null) {
  await db.insert(partnerLeads).values({ ...input, userId });
}

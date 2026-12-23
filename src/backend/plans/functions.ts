import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { id } from '../input';
import { leadInput, purchaseInput, statsInput } from './input';

/** Simulated checkout (test site only; refused on the live site until a payment provider exists). */
export const purchasePlanFn = createServerFn({ method: 'POST' })
  .validator(purchaseInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { purchasePlan } = await import('./service');
    return userAction({ provider: true }, (ctx) => purchasePlan(ctx, data));
  });

export const myPlanFn = createServerFn({ method: 'GET' })
  .validator(z.object({ tripId: id.optional() }))
  .handler(async ({ data }) => {
    const { requireUser } = await import('../action');
    const { getDb } = await import('../db/client');
    const { myPlan } = await import('./service');
    const user = await requireUser();
    if (data.tripId) await (await import('../access')).ownTrip(getDb(), user, data.tripId);
    return myPlan(getDb(), user, data.tripId);
  });

/** The signed-in provider's statistics (Jastiper Pro). Null without Pro: the page then shows what Pro adds. */
export const providerStatsFn = createServerFn({ method: 'GET' })
  .validator(statsInput)
  .handler(async ({ data }) => {
    const { requireUser } = await import('../action');
    const { getDb } = await import('../db/client');
    const { providerStats } = await import('./stats');
    return providerStats(getDb(), await requireUser(), data.days);
  });

/** Partnership enquiry from the pricing page. Signed in or not; rate limited per IP (and per user when signed in). */
export const createLeadFn = createServerFn({ method: 'POST' })
  .validator(leadInput)
  .handler(async ({ data }) => {
    const { clientIp } = await import('../action');
    const { getSessionUser } = await import('../auth/session');
    const { getDb } = await import('../db/client');
    const { hit } = await import('../rateLimit');
    const { createLead } = await import('./service');
    const user = await getSessionUser();
    const ip = clientIp();
    await hit('lead', [ip && `ip:${ip}`, user && `user:${user.id}`]);
    await createLead(getDb(), data, user?.id ?? null);
    return { ok: true as const };
  });

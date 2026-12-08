/**
 * Admin server functions (/admin). Reads check the admin role on the server; writes go through
 * `userAction({ admin: true })`, and the services check the role again and write the audit log.
 * Also the public reads of the editable texts (terms, privacy, safety guide).
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { TEXT_KEYS } from '@/lib/domain/texts';
import { id } from '../input';
import { blockInput, removeTripInput, settingInput, textInput, ticketReviewInput } from './service';

async function adminDb() {
  const { requireUser } = await import('../action');
  const { getDb } = await import('../db/client');
  const { requireAdmin } = await import('./service');
  requireAdmin(await requireUser());
  return getDb();
}

export const adminReportsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await adminDb();
  return (await import('./service')).listReports(db);
});

export const adminUsersFn = createServerFn({ method: 'GET' })
  .validator(z.object({ q: z.string().trim().max(80).optional() }))
  .handler(async ({ data }) => {
    const db = await adminDb();
    return (await import('./service')).listUsers(db, data.q || undefined);
  });

export const adminTicketsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await adminDb();
  return (await import('./service')).listTickets(db);
});

export const adminLeadsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await adminDb();
  return (await import('./service')).listLeads(db);
});

export const adminNumbersFn = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await adminDb();
  const s = await import('./service');
  return { revenue: await s.revenueByMonth(db), usage: await s.usageNumbers(db) };
});

export const adminAuditFn = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await adminDb();
  const rows = await (await import('./service')).auditTail(db);
  // Audit data holds only plain values (ids, names of banks, numbers); sent as text for display.
  return rows.map((r) => ({ ...r, data: r.data ? JSON.stringify(r.data) : null }));
});

export const adminTextsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await adminDb();
  return (await import('./service')).allTexts(db);
});

export const adminSettingsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await adminDb();
  return (await import('./service')).allSettings(db);
});

// ── Actions ────────────────────────────────────────────────────────────────────────────────────

export const setReportStatusFn = createServerFn({ method: 'POST' })
  .validator(z.object({ reportId: id, status: z.enum(['open', 'resolved']) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { setReportStatus } = await import('./service');
    return userAction({ admin: true }, (ctx) => setReportStatus(ctx, data.reportId, data.status));
  });

export const removeTripFn = createServerFn({ method: 'POST' })
  .validator(removeTripInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { removeTrip } = await import('./service');
    return userAction({ admin: true }, (ctx) => removeTrip(ctx, data.tripId, data.reason));
  });

export const restoreTripFn = createServerFn({ method: 'POST' })
  .validator(z.object({ tripId: id }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { restoreTrip } = await import('./service');
    return userAction({ admin: true }, (ctx) => restoreTrip(ctx, data.tripId));
  });

export const blockUserFn = createServerFn({ method: 'POST' })
  .validator(blockInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { blockUser } = await import('./service');
    return userAction({ admin: true }, (ctx) => blockUser(ctx, data.userId, data.reason));
  });

export const unblockUserFn = createServerFn({ method: 'POST' })
  .validator(z.object({ userId: id }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { unblockUser } = await import('./service');
    return userAction({ admin: true }, (ctx) => unblockUser(ctx, data.userId));
  });

export const reviewTicketFn = createServerFn({ method: 'POST' })
  .validator(ticketReviewInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { reviewTicket } = await import('./service');
    return userAction({ admin: true }, (ctx) => reviewTicket(ctx, data));
  });

/** Saves one setting (any key, categories included: B's category editor may use it). */
export const saveSettingFn = createServerFn({ method: 'POST' })
  .validator(settingInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { saveSettingAction } = await import('./service');
    return userAction({ admin: true }, (ctx) => saveSettingAction(ctx, data.key, data.value));
  });

export const saveTextFn = createServerFn({ method: 'POST' })
  .validator(textInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { saveTextAction } = await import('./service');
    return userAction({ admin: true }, (ctx) => saveTextAction(ctx, data.key, data.body));
  });

// ── Public texts ───────────────────────────────────────────────────────────────────────────────

/** The latest version of a text with its date (pages /syarat, /privasi, /safety; the terms re-accept prompt). */
export const pageTextFn = createServerFn({ method: 'GET' })
  .validator(z.object({ key: z.enum(TEXT_KEYS) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { texts } = await import('../db/schema');
    const { and, eq } = await import('drizzle-orm');
    const { getText } = await import('../settings');
    const db = getDb();
    const t = await getText(db, data.key);
    const [row] = t.version ? await db.select({ createdAt: texts.createdAt }).from(texts).where(and(eq(texts.key, data.key), eq(texts.version, t.version))) : [];
    return { key: data.key, body: t.body, version: t.version, updatedAt: row?.createdAt ?? null };
  });

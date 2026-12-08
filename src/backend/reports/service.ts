/**
 * Reports (backlog 4.6). Any signed-in user reports a listing, a user, or an order they are a party of (a provider
 * reports a buyer from the request). Rate limited per user and per IP (the `report` gate in ./functions.ts). Every
 * admin gets a bell notice and an email for each new report.
 */
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { REPORT_REASONS, REPORT_TARGET_LABEL } from '@/lib/domain/reports';
import type { Ctx } from '../action';
import { orderFor } from '../access';
import { reports, trips, users } from '../db/schema';
import { HttpError, UserError } from '../errors';
import { id, optStr } from '../input';
import { getText } from '../settings';

export const reportInput = z.object({
  targetType: z.enum(['trip', 'user', 'order']),
  targetId: id,
  reason: z.enum(REPORT_REASONS),
  note: optStr(1000),
});

const notFound = () => new HttpError(404, 'Tidak ditemukan.');

export async function createReport(ctx: Ctx, input: z.output<typeof reportInput>) {
  let label: string;
  if (input.targetType === 'trip') {
    const [t] = await ctx.db.select({ title: trips.title, code: trips.code, status: trips.status, ownerId: trips.ownerId }).from(trips).where(eq(trips.id, input.targetId));
    if (!t || t.status === 'draft') throw notFound();
    if (t.ownerId === ctx.user.id) throw new UserError('Anda tidak bisa melaporkan listing sendiri.');
    label = `listing "${t.title}" (${t.code})`;
  } else if (input.targetType === 'user') {
    const [u] = await ctx.db.select({ name: users.name }).from(users).where(and(eq(users.id, input.targetId), isNull(users.deletedAt)));
    if (!u) throw notFound();
    if (input.targetId === ctx.user.id) throw new UserError('Anda tidak bisa melaporkan diri sendiri.');
    label = `pengguna ${u.name}`;
  } else {
    // Only the order's buyer or provider can report it (others get "not found").
    const { trip } = await orderFor(ctx.db, ctx.user, input.targetId);
    label = `order di "${trip.title}"`;
  }
  const [row] = await ctx.db
    .insert(reports)
    .values({ reporterId: ctx.user.id, targetType: input.targetType, targetId: input.targetId, reason: input.reason, note: input.note })
    .returning({ id: reports.id });

  const admins = await ctx.db.select({ id: users.id }).from(users).where(and(eq(users.role, 'admin'), isNull(users.deletedAt), isNull(users.blockedAt)));
  for (const a of admins)
    await ctx.notify(a.id, {
      title: `Laporan baru: ${REPORT_TARGET_LABEL[input.targetType]}`,
      body: `${ctx.user.name} melaporkan ${label}. Alasan: ${input.reason}.${input.note ? `\nCatatan: ${input.note}` : ''}`,
      link: '/admin',
      email: true,
    });
  return { reportId: row.id, thanks: (await getText(ctx.db, 'report_thanks')).body };
}

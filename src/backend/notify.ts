/**
 * Notifications (backlog 3.5): the in-app bell, plus an email with a link to the page. Someone who signed up by
 * phone and has no email gets the same message on their verified phone. The bell row is written in the action's
 * transaction; the message goes out only after it commits.
 */
import { eq } from 'drizzle-orm';
import type { DbOrTx } from './db/client';
import { notifications, users } from './db/schema';
import { env } from './env';
import { send } from './messaging/send';

export type Notice = { title: string; body?: string; link?: string; email?: boolean };

export async function notifyUser(db: DbOrTx, userId: string, n: Notice, afterCommit: (fn: () => Promise<void>) => void) {
  await db.insert(notifications).values({ userId, title: n.title, body: n.body, link: n.link });
  if (!n.email) return;
  const [u] = await db
    .select({ email: users.email, phone: users.phone, phoneVerifiedAt: users.phoneVerifiedAt, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.id, userId));
  if (!u || u.deletedAt) return;
  const to = u.email ? { channel: 'email' as const, to: u.email } : u.phone && u.phoneVerifiedAt ? { channel: 'phone' as const, to: u.phone } : null;
  if (!to) return;
  const link = n.link ? `${env.appUrl()}${n.link}` : env.appUrl();
  afterCommit(() => send({ ...to, subject: n.title, body: `${n.body ?? ''}\n\n${link}`.trim() }));
}

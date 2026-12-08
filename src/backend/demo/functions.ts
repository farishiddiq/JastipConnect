/**
 * Test-site tools (backlog 1.2): the account switcher, the data reset and the dev outbox. Every function here
 * refuses unless DEMO_MODE=true, checked on the server, so the live site has none of them whatever the browser sends.
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

async function requireDemo() {
  const { env } = await import('../env');
  const { HttpError } = await import('../errors');
  if (!env.demoMode()) throw new HttpError(404, 'Tidak ditemukan.');
}

export const listDemoAccountsFn = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDemo();
  const { getDb } = await import('../db/client');
  const { users } = await import('../db/schema');
  const { asc, eq } = await import('drizzle-orm');
  return getDb()
    .select({ id: users.id, name: users.name, city: users.city, role: users.role, provider: users.phoneVerifiedAt })
    .from(users)
    .where(eq(users.demo, true))
    .orderBy(asc(users.role), asc(users.name));
});

export const demoSignInFn = createServerFn({ method: 'POST' })
  .validator(z.object({ userId: z.uuid() }))
  .handler(async ({ data }) => {
    await requireDemo();
    const { getDb } = await import('../db/client');
    const { users } = await import('../db/schema');
    const { and, eq } = await import('drizzle-orm');
    const { createSession } = await import('../auth/session');
    const { HttpError } = await import('../errors');
    const [u] = await getDb().select({ id: users.id }).from(users).where(and(eq(users.id, data.userId), eq(users.demo, true)));
    if (!u) throw new HttpError(404, 'Tidak ditemukan.');
    await createSession(getDb(), u.id);
    return { ok: true as const };
  });

export const resetDemoFn = createServerFn({ method: 'POST' }).handler(async () => {
  await requireDemo();
  const { getDb } = await import('../db/client');
  const { resetAndSeed } = await import('../db/seed');
  const { destroySession } = await import('../auth/session');
  await destroySession();
  await resetAndSeed(getDb());
  return { ok: true as const };
});

export const devOutboxFn = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDemo();
  const { getDb } = await import('../db/client');
  const { devOutbox } = await import('../db/schema');
  const { desc } = await import('drizzle-orm');
  return getDb().select().from(devOutbox).orderBy(desc(devOutbox.createdAt)).limit(30);
});

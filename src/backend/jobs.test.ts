/** Expiry without a timer, as on Vercel, and the settings a hosted site gets from its environment. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { runAs } from './action';
import { useDbForTests, type Db } from './db/client';
import { loginTokens, orders } from './db/schema';
import { databaseUrl } from './db/url';
import { env } from './env';
import { runDueJobs } from './jobs';
import { createRequest } from './orders/service';
import { makeTrip, makeUser, testDb } from './testing/db';

let db: Db;
beforeAll(async () => {
  db = await testDb();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  useDbForTests(db);
});

async function staleOrder() {
  const trip = await makeTrip(db, await makeUser(db, { provider: true }));
  const r = await runAs(await makeUser(db), null, {}, (ctx) =>
    createRequest(ctx, { kind: 'bagasi', tripId: trip.id, declaredKg: 2, contents: ['makanan'], note: null, recipientName: 'Ibu Sari', recipientPhone: '+6281311112222', recipientAddress: 'Jl. Melati 1, Jakarta' }),
  );
  if (!r.ok) throw new Error(r.error);
  await db.update(orders).set({ holdExpiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, r.orderId));
  return async () => (await db.select().from(orders).where(eq(orders.id, r.orderId)))[0].status;
}

describe('runDueJobs', () => {
  const start = Date.now();

  it('expires requests, at most once a minute', async () => {
    const first = await staleOrder();
    await runDueJobs(start);
    expect(await first()).toBe('expired');

    const second = await staleOrder();
    await runDueJobs(start + 30_000);
    expect(await second()).toBe('requested');
    await runDueJobs(start + 61_000);
    expect(await second()).toBe('expired');
  });

  it('deletes sign-in links a day after they expired, and keeps newer ones', async () => {
    const link = (id: string, hours: number) => ({ id, purpose: 'login' as const, channel: 'email' as const, target: `${id}@test.local`, expiresAt: new Date(Date.now() + hours * 3_600_000) });
    await db.insert(loginTokens).values([link('old', -25), link('recent', -1), link('live', 1)]);
    await runDueJobs(start + 130_000);
    expect((await db.select().from(loginTokens)).map((t) => t.id).sort()).toEqual(['live', 'recent']);
  });

  it('never fails the request it runs before', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    useDbForTests({ transaction: () => Promise.reject(new Error('database down')) } as unknown as Db);
    await expect(runDueJobs(start + 200_000)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
  });
});

describe('hosted environment', () => {
  it('uses the Vercel address unless APP_URL is set, and trusts its proxy', () => {
    vi.stubEnv('APP_URL', '');
    vi.stubEnv('TRUST_PROXY', '');
    vi.stubEnv('VERCEL', '');
    expect(env.trustProxy()).toBe(false);
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'site.vercel.app');
    expect(env.trustProxy()).toBe(true);
    expect(env.appUrl()).toBe('https://site.vercel.app');
    vi.stubEnv('APP_URL', 'https://jastip.test/');
    expect(env.appUrl()).toBe('https://jastip.test');
  });

  it('drops only channel_binding from a database address', () => {
    expect(databaseUrl('postgres://u:p%40x@h/db?sslmode=require&channel_binding=require')).toBe('postgres://u:p%40x@h/db?sslmode=require');
    expect(databaseUrl('postgres://u:p@h/db?sslmode=require')).toBe('postgres://u:p@h/db?sslmode=require');
  });
});

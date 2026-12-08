/**
 * Rate limits per user and per IP (backlog 1.7, 4.11). One fixed window per key, counted in a single statement so
 * parallel requests cannot all slip under the limit. Counted on the side pool: a refused action rolls back, the
 * count must not.
 */
import { sql } from 'drizzle-orm';
import type { RateAction } from '@/lib/domain/settings';
import { getDb, getSideDb } from './db/client';
import { attempts } from './db/schema';
import { HttpError } from './errors';
import { getSetting } from './settings';

/** Counts one try of `action` for each key ("ip:1.2.3.4", "user:<id>", "target:<email>") and refuses past the limit. */
export async function hit(action: RateAction, keys: (string | null | undefined)[]) {
  const { max, windowMinutes } = (await getSetting(getDb(), 'rateLimits'))[action];
  for (const k of keys) {
    if (!k) continue;
    const key = `${action}:${k}`;
    const over = sql`${attempts.windowStart} < now() - make_interval(mins => ${windowMinutes})`;
    const [row] = await getSideDb()
      .insert(attempts)
      .values({ key, count: 1, windowStart: sql`now()` })
      .onConflictDoUpdate({
        target: attempts.key,
        set: {
          count: sql`case when ${over} then 1 else ${attempts.count} + 1 end`,
          windowStart: sql`case when ${over} then now() else ${attempts.windowStart} end`,
        },
      })
      .returning({ count: attempts.count });
    if (row.count > max) throw new HttpError(429, `Terlalu banyak percobaan. Coba lagi dalam ${windowMinutes} menit.`);
  }
}

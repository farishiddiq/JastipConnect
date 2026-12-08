/**
 * Background jobs in the server process. Every minute: expire requests whose hold ran out and tell the buyers
 * (backlog 3.1, 4.8). Started once, when the database pool is first opened; never in tests.
 */
import { getDb } from './db/client';
import { reportError } from './monitoring';

let started = false;

export function startJobs() {
  if (started || process.env.VITEST) return;
  started = true;
  const tick = async () => {
    try {
      const { expireStale } = await import('./orders/service');
      const queued: (() => Promise<void>)[] = [];
      await getDb().transaction((tx) => expireStale(tx, undefined, (fn) => queued.push(fn)));
      for (const fn of queued) await fn().catch((e) => reportError(e, 'jobs.expire.mail'));
    } catch (e) {
      reportError(e, 'jobs.expire');
    }
  };
  setInterval(tick, 60_000).unref();
  void tick();
}

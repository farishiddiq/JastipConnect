/**
 * Background jobs. Every minute: expire requests whose hold ran out and tell the buyers (backlog 3.1, 4.8), and
 * delete old sign-in links and codes, which hold personal data.
 * On our own server a timer runs them, started once when the database pool is first opened (never in tests). Vercel
 * runs nothing between requests, so there src/start.ts calls `runDueJobs` before a request is answered.
 */
import { getDb } from './db/client';
import { env } from './env';
import { reportError } from './monitoring';

const EVERY_MS = 60_000;

async function runJobs() {
  try {
    const { expireStale } = await import('./orders/service');
    const queued: (() => Promise<void>)[] = [];
    await getDb().transaction((tx) => expireStale(tx, undefined, (fn) => queued.push(fn)));
    for (const fn of queued) await fn().catch((e) => reportError(e, 'jobs.expire.mail'));
  } catch (e) {
    reportError(e, 'jobs.expire');
  }
  try {
    const { sweepLoginTokens } = await import('./auth/login');
    await sweepLoginTokens(getDb());
  } catch (e) {
    reportError(e, 'jobs.sweepLoginTokens');
  }
}

let started = false;

export function startJobs() {
  if (started || process.env.VITEST || env.vercel()) return;
  started = true;
  setInterval(runJobs, EVERY_MS).unref();
  void runJobs();
}

let lastRun = 0;

/** Runs the jobs if this instance has not in the last minute. Never throws: a request must not fail over them. */
export async function runDueJobs(now = Date.now()) {
  if (now - lastRun < EVERY_MS) return;
  lastRun = now;
  await runJobs();
}

/**
 * Every server function that changes data runs its body through `userAction` (docs/adr/0002). It:
 * 1. requires a signed-in user who is not blocked (and, by gate, an admin, or a provider ready to publish);
 * 2. counts the rate limit for the action per user and per IP (backlog 1.7, 4.11);
 * 3. runs the body in one transaction; a thrown UserError rolls it back and becomes { ok: false, error };
 * 4. after commit, sends the emails and messages the body queued.
 * Who may touch which row is checked inside the body with the helpers in ./access.ts.
 *
 * Server-only: server functions import it lazily (`await import('@/backend/action')`).
 */
import { getRequestIP } from '@tanstack/react-start/server';
import type { RateAction } from '@/lib/domain/settings';
import { audit, track, type UsageEvent } from './audit';
import { providerGaps } from './auth/provider';
import { getSessionUser, type SessionUser } from './auth/session';
import { getDb, type Tx } from './db/client';
import { env } from './env';
import { HttpError, safe, UserError, type Outcome } from './errors';
import { reportError } from './monitoring';
import { notifyUser, type Notice } from './notify';
import { hit } from './rateLimit';

export type Gate = {
  /** Only the admin. */
  admin?: boolean;
  /** Only a provider with a verified phone, accepted terms and payment details (backlog 1.4, 1.6). */
  provider?: boolean;
  /** Counted against this rate limit per user and per IP. */
  rate?: RateAction;
};

export type Ctx = {
  user: SessionUser;
  db: Tx;
  ip: string | null;
  /** Runs after the transaction commits (emails, messages). Failures are reported, never thrown. */
  afterCommit(fn: () => Promise<void>): void;
  notify(userId: string, n: Notice): Promise<void>;
  audit(action: string, target?: { type: string; id: string }, data?: Record<string, unknown>): Promise<void>;
  track(name: UsageEvent, tripId?: string | null): Promise<void>;
};

export function clientIp(): string | null {
  try {
    return getRequestIP({ xForwardedFor: env.trustProxy() }) ?? null;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, 'Silakan masuk dulu.');
  return user;
}

export async function userAction<T extends object = Record<never, never>>(
  gate: Gate,
  body: (ctx: Ctx) => Promise<T | void>,
): Promise<Outcome<T>> {
  const user = await requireUser();
  if (gate.admin && user.role !== 'admin') throw new HttpError(403, 'Hanya admin.');
  const ip = clientIp();
  if (gate.rate) await hit(gate.rate, [`user:${user.id}`, ip && `ip:${ip}`]);
  return runAs(user, ip, gate, body);
}

/** The body of `userAction` for a given user; tests call it directly. */
export async function runAs<T extends object>(
  user: SessionUser,
  ip: string | null,
  gate: Gate,
  body: (ctx: Ctx) => Promise<T | void>,
): Promise<Outcome<T>> {
  const queued: (() => Promise<void>)[] = [];
  const outcome = await safe<T>(() =>
    getDb().transaction(async (tx) => {
      if (gate.provider) {
        const gaps = await providerGaps(tx, user);
        if (gaps.length) throw new UserError('Lengkapi profil penyedia dulu: verifikasi nomor, setujui syarat, dan isi rekening.', 'provider_incomplete');
      }
      const ctx: Ctx = {
        user,
        db: tx,
        ip,
        afterCommit: (fn) => queued.push(fn),
        notify: (userId, n) => notifyUser(tx, userId, n, (fn) => queued.push(fn)),
        audit: (action, target, data) => audit(tx, user.id, action, target, data),
        track: (name, tripId) => track(tx, name, tripId),
      };
      return body(ctx);
    }),
  );
  if (outcome.ok) for (const fn of queued) await fn().catch((e) => reportError(e, 'afterCommit'));
  return outcome;
}

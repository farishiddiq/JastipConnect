/**
 * Sign-in server functions. Server modules are imported inside handlers so that none of them (or the database
 * driver) ends up in the browser bundle; only the input schemas are shared.
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { email, phone, str } from '../input';

const signup = z.object({ name: str(80), phone: phone.optional(), acceptTerms: z.literal(true) });

const signInInput = z.discriminatedUnion('channel', [
  z.object({ channel: z.literal('email'), target: email, signup: signup.optional(), next: z.string().max(500).optional(), draft: z.unknown().optional() }),
  z.object({ channel: z.literal('phone'), target: phone, signup: signup.optional(), next: z.string().max(500).optional(), draft: z.unknown().optional() }),
]);

/** Sends a magic link. Always answers the same way, whether or not the account exists. */
export const requestSignInFn = createServerFn({ method: 'POST' })
  .validator(signInInput)
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { clientIp } = await import('../action');
    const { hit } = await import('../rateLimit');
    const { reportError } = await import('../monitoring');
    const { requestMagicLink } = await import('./login');
    const ip = clientIp();
    await hit('signIn', [ip && `ip:${ip}`, `target:${data.target}`]);
    if (data.signup) await hit('signUp', [ip && `ip:${ip}`]);
    // A request draft is kept with the link (backlog 1.5); cap it so the table cannot be used as storage.
    const draft = data.draft !== undefined && JSON.stringify(data.draft).length <= 8_000 ? data.draft : undefined;
    const queued: (() => Promise<void>)[] = [];
    await getDb().transaction((tx) => requestMagicLink(tx, { ...data, draft }, (fn) => queued.push(fn)));
    for (const fn of queued) await fn().catch((e) => reportError(e, 'requestSignIn'));
    return { ok: true as const };
  });

export const inspectLinkFn = createServerFn({ method: 'POST' })
  .validator(z.object({ token: z.string().max(200) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { inspectMagicLink } = await import('./login');
    return inspectMagicLink(getDb(), data.token);
  });

export const completeSignInFn = createServerFn({ method: 'POST' })
  .validator(z.object({ token: z.string().max(200), signup: signup.optional() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('../db/client');
    const { clientIp } = await import('../action');
    const { hit } = await import('../rateLimit');
    const { safe } = await import('../errors');
    const { completeMagicLink } = await import('./login');
    const { createSession } = await import('./session');
    const ip = clientIp();
    await hit('signIn', [ip && `ip:${ip}`]);
    return safe(() =>
      getDb().transaction(async (tx) => {
        const r = await completeMagicLink(tx, data.token, data.signup);
        await createSession(tx, r.userId);
        // JSON text: the draft's shape belongs to the request form, which parses it (src/lib/draft.ts).
        return { next: r.next, draft: r.draft == null ? null : JSON.stringify(r.draft) };
      }),
    );
  });

export const signOutFn = createServerFn({ method: 'POST' }).handler(async () => {
  const { destroySession } = await import('./session');
  await destroySession();
  return { ok: true as const };
});

/** The signed-in user (private fields included: it is their own), or null. */
export const getMeFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getSessionUser } = await import('./session');
  const { getDb } = await import('../db/client');
  const { providerGaps } = await import('./provider');
  const { env } = await import('../env');
  const user = await getSessionUser();
  if (!user) return { user: null, providerGaps: [] as string[], demoMode: env.demoMode() };
  return { user, providerGaps: await providerGaps(getDb(), user), demoMode: env.demoMode() };
});

export const requestPhoneCodeFn = createServerFn({ method: 'POST' })
  .validator(z.object({ phone }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { requestPhoneCode } = await import('./login');
    return userAction({ rate: 'code' }, async (ctx) => {
      const { hit } = await import('../rateLimit');
      await hit('code', [`target:${data.phone}`]);
      await requestPhoneCode(ctx.db, ctx.user, data.phone, ctx.afterCommit);
    });
  });

export const verifyPhoneCodeFn = createServerFn({ method: 'POST' })
  .validator(z.object({ code: z.string().regex(/^\d{6}$/) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { getSideDb } = await import('../db/client');
    const { loginTokens } = await import('../db/schema');
    const { eq, sql } = await import('drizzle-orm');
    const { UserError } = await import('../errors');
    const { verifyPhoneCode } = await import('./login');
    let failedToken: string | null = null;
    const out = await userAction({}, async (ctx) => {
      const r = await verifyPhoneCode(ctx.db, ctx.user, data.code);
      if (!r.ok) {
        failedToken = r.tokenId;
        throw new UserError('Kode salah.', 'code_invalid');
      }
    });
    // Counted outside the refused transaction, so wrong guesses add up (5 tries per code).
    if (failedToken)
      await getSideDb().update(loginTokens).set({ attempts: sql`${loginTokens.attempts} + 1` }).where(eq(loginTokens.id, failedToken));
    return out;
  });

/** Accepts the current terms (backlog 1.3): saves the version and the time. */
export const acceptTermsFn = createServerFn({ method: 'POST' }).handler(async () => {
  const { userAction } = await import('../action');
  const { getText } = await import('../settings');
  const { users } = await import('../db/schema');
  const { eq } = await import('drizzle-orm');
  return userAction({}, async (ctx) => {
    const { version } = await getText(ctx.db, 'terms');
    await ctx.db.update(users).set({ termsVersion: version, termsAcceptedAt: new Date() }).where(eq(users.id, ctx.user.id));
  });
});

/** Klien / Provider header switch. */
export const setModeFn = createServerFn({ method: 'POST' })
  .validator(z.object({ mode: z.enum(['client', 'provider']) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { users } = await import('../db/schema');
    const { eq } = await import('drizzle-orm');
    return userAction({}, async (ctx) => {
      await ctx.db.update(users).set({ mode: data.mode }).where(eq(users.id, ctx.user.id));
    });
  });

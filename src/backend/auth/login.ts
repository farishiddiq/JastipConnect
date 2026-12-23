/**
 * Passwordless sign-in (backlog 1.1, 1.5, 1.6).
 *
 * Magic link: the user gives an email or a phone number; we send a single-use link valid for 20 minutes. The same
 * answer is given whether or not an account exists, so the form cannot be used to find out who is registered.
 * Opening the link shows a "Lanjut masuk" page (src/routes/auth.tsx) that posts the token: link scanners in
 * email apps fetch links and would otherwise use them up. A new account is created when the link is used, with
 * the name, phone and terms acceptance given before (`signup`) or on that page.
 *
 * Phone code: a signed-in user confirms their phone with a 6-digit code, 5 tries, 10 minutes (backlog 1.6).
 * One verified phone belongs to one account (unique index users_verified_phone_key).
 */
import { randomInt, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client';
import { loginTokens, users } from '../db/schema';
import { env } from '../env';
import { UserError } from '../errors';
import { safeNext } from '../input';
import { send } from '../messaging/send';
import { getText } from '../settings';
import { track } from '../audit';
import { hashToken, newToken, type SessionUser } from './session';

const LINK_MINUTES = 20;
const CODE_MINUTES = 10;
const CODE_TRIES = 5;

export type SignupInfo = { name: string; phone?: string; acceptTerms: true };

export async function requestMagicLink(
  db: DbOrTx,
  input: { channel: 'email' | 'phone'; target: string; signup?: SignupInfo; next?: string; draft?: unknown },
  afterCommit: (fn: () => Promise<void>) => void,
) {
  const token = newToken();
  const terms = await getText(db, 'terms');
  await db.insert(loginTokens).values({
    id: hashToken(token),
    purpose: 'login',
    channel: input.channel,
    target: input.target,
    signup: input.signup ? { name: input.signup.name, phone: input.signup.phone, termsVersion: terms.version } : null,
    next: safeNext(input.next),
    draft: input.draft ?? null,
    expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000),
  });
  const link = `${env.appUrl()}/auth?token=${token}`;
  afterCommit(() =>
    send({
      channel: input.channel,
      to: input.target,
      subject: 'Link masuk JastipConnect',
      body: `Buka link ini untuk masuk (berlaku ${LINK_MINUTES} menit, sekali pakai):\n${link}\n\nAbaikan pesan ini jika Anda tidak memintanya.`,
    }),
  );
}

/** What the "Lanjut masuk" page needs to know before posting: is a name and terms acceptance still missing? */
export async function inspectMagicLink(db: DbOrTx, token: string) {
  const row = await liveToken(db, token);
  if (!row) return { valid: false as const };
  const existing = await findByTarget(db, row.channel, row.target);
  return { valid: true as const, needsSignup: !existing && !row.signup, channel: row.channel };
}

export async function completeMagicLink(db: DbOrTx, token: string, signup?: SignupInfo) {
  const row = await liveToken(db, token);
  if (!row) throw new UserError('Link sudah kedaluwarsa atau sudah dipakai. Minta link baru.', 'link_invalid');
  // Mark used first, in the same transaction: two tabs posting the same link cannot both sign in.
  const [used] = await db
    .update(loginTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(loginTokens.id, row.id), isNull(loginTokens.usedAt)))
    .returning({ id: loginTokens.id });
  if (!used) throw new UserError('Link sudah dipakai. Minta link baru.', 'link_invalid');

  const now = new Date();
  let user = await findByTarget(db, row.channel, row.target);
  if (user) {
    if (user.blockedAt) throw new UserError('Akun ini diblokir.', 'blocked');
    // Using the link proves the user holds this email or phone.
    if (row.channel === 'email' && !user.emailVerifiedAt) await db.update(users).set({ emailVerifiedAt: now }).where(eq(users.id, user.id));
    if (row.channel === 'phone' && !user.phoneVerifiedAt)
      await db.update(users).set({ phone: row.target, phoneVerifiedAt: now }).where(eq(users.id, user.id));
  } else {
    const terms = await getText(db, 'terms');
    const info = row.signup ?? (signup ? { name: signup.name, phone: signup.phone, termsVersion: terms.version } : null);
    if (!info) throw new UserError('Isi nama dan setujui syarat untuk membuat akun.', 'signup_needed');
    const [created] = await db
      .insert(users)
      .values({
        name: info.name,
        email: row.channel === 'email' ? row.target : null,
        emailVerifiedAt: row.channel === 'email' ? now : null,
        phone: row.channel === 'phone' ? row.target : (info.phone ?? null),
        phoneVerifiedAt: row.channel === 'phone' ? now : null,
        termsVersion: info.termsVersion,
        termsAcceptedAt: now,
      })
      .returning();
    user = created;
    await track(db, 'sign_up');
  }
  return { userId: user.id, next: row.next ?? '/', draft: row.draft };
}

/** Links and codes hold a contact, a name and sometimes a request draft (an address): gone a day after they expire. */
export async function sweepLoginTokens(db: DbOrTx, now = new Date()) {
  await db.delete(loginTokens).where(lt(loginTokens.expiresAt, new Date(now.getTime() - 86_400_000)));
}

async function liveToken(db: DbOrTx, token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [row] = await db
    .select()
    .from(loginTokens)
    .where(
      and(eq(loginTokens.id, hashToken(token)), eq(loginTokens.purpose, 'login'), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, new Date())),
    );
  return row ?? null;
}

async function findByTarget(db: DbOrTx, channel: 'email' | 'phone', target: string) {
  const where =
    channel === 'email'
      ? and(eq(users.email, target), isNull(users.deletedAt))
      : and(eq(users.phone, target), sql`${users.phoneVerifiedAt} is not null`, isNull(users.deletedAt));
  const [u] = await db.select().from(users).where(where);
  return u ?? null;
}

// ── Phone code ──────────────────────────────────────────────────────────────────────────────────

export async function requestPhoneCode(db: DbOrTx, user: SessionUser, phone: string, afterCommit: (fn: () => Promise<void>) => void) {
  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.phone, phone), sql`${users.phoneVerifiedAt} is not null`));
  if (taken && taken.id !== user.id) throw new UserError('Nomor ini sudah dipakai akun lain.', 'phone_taken');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await db.insert(loginTokens).values({
    id: hashToken(newToken()),
    purpose: 'verify_phone',
    channel: 'phone',
    target: phone,
    userId: user.id,
    codeHash: hashToken(`${user.id}:${code}`),
    expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
  });
  afterCommit(() => send({ channel: 'phone', to: phone, subject: 'Kode JastipConnect', body: `Kode verifikasi Anda: ${code}. Berlaku ${CODE_MINUTES} menit.` }));
}

export async function verifyPhoneCode(db: DbOrTx, user: SessionUser, code: string) {
  const [row] = await db
    .select()
    .from(loginTokens)
    .where(
      and(
        eq(loginTokens.userId, user.id),
        eq(loginTokens.purpose, 'verify_phone'),
        isNull(loginTokens.usedAt),
        gt(loginTokens.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(loginTokens.createdAt))
    .limit(1)
    .for('update');
  if (!row || row.attempts >= CODE_TRIES) throw new UserError('Kode kedaluwarsa. Minta kode baru.', 'code_invalid');
  const expected = Buffer.from(row.codeHash ?? '', 'hex');
  const given = Buffer.from(hashToken(`${user.id}:${code}`), 'hex');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    // The failed try must count even though this action is refused, so it is not rolled back: see verify in functions.
    return { ok: false as const, tokenId: row.id };
  }
  await db.update(loginTokens).set({ usedAt: new Date() }).where(eq(loginTokens.id, row.id));
  try {
    await db.update(users).set({ phone: row.target, phoneVerifiedAt: new Date() }).where(eq(users.id, user.id));
  } catch {
    throw new UserError('Nomor ini sudah dipakai akun lain.', 'phone_taken');
  }
  return { ok: true as const };
}

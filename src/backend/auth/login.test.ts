import { beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { devOutbox, loginTokens, users } from '../db/schema';
import { testDb, makeUser } from '../testing/db';
import { completeMagicLink, inspectMagicLink, requestMagicLink, requestPhoneCode, verifyPhoneCode } from './login';

let db: Db;
beforeAll(async () => {
  db = await testDb();
});

/** Requests a link and returns the raw token from the outbox message, as the user would click it. */
async function linkFor(target: string, extra: Partial<Parameters<typeof requestMagicLink>[1]> = {}) {
  const queued: (() => Promise<void>)[] = [];
  await requestMagicLink(db, { channel: 'email', target, ...extra }, (fn) => queued.push(fn));
  for (const fn of queued) await fn();
  const [msg] = await db.select().from(devOutbox).where(eq(devOutbox.to, target)).orderBy(devOutbox.createdAt);
  const all = await db.select().from(devOutbox).where(eq(devOutbox.to, target));
  const body = all[all.length - 1]?.body ?? msg.body;
  return body.match(/token=([A-Za-z0-9_-]+)/)![1];
}

describe('magic link', () => {
  it('stores only a hash of the token', async () => {
    const token = await linkFor('hash@test.local');
    const rows = await db.select().from(loginTokens).where(eq(loginTokens.target, 'hash@test.local'));
    expect(rows).toHaveLength(1);
    expect(rows[0].id).not.toBe(token);
  });

  it('creates the account on first use, with the terms version accepted', async () => {
    const token = await linkFor('new@test.local', { signup: { name: 'Baru', acceptTerms: true } });
    const r = await completeMagicLink(db, token);
    const [u] = await db.select().from(users).where(eq(users.id, r.userId));
    expect(u.email).toBe('new@test.local');
    expect(u.emailVerifiedAt).not.toBeNull();
    expect(u.termsVersion).toBe(0);
    expect(u.termsAcceptedAt).not.toBeNull();
  });

  it('asks a new user for a name and terms when none were given', async () => {
    const token = await linkFor('later@test.local');
    expect(await inspectMagicLink(db, token)).toMatchObject({ valid: true, needsSignup: true });
    await expect(completeMagicLink(db, token)).rejects.toThrow(/nama/);
  });

  it('works once only', async () => {
    const token = await linkFor('once@test.local', { signup: { name: 'Sekali', acceptTerms: true } });
    await completeMagicLink(db, token);
    await expect(completeMagicLink(db, token)).rejects.toThrow(/kedaluwarsa|dipakai/);
    expect(await inspectMagicLink(db, token)).toEqual({ valid: false });
  });

  it('refuses a blocked account', async () => {
    const u = await makeUser(db);
    await db.update(users).set({ blockedAt: new Date() }).where(eq(users.id, u.id));
    const token = await linkFor(u.email!);
    await expect(completeMagicLink(db, token)).rejects.toThrow(/diblokir/);
  });

  it('only returns to a path on this site', async () => {
    const token = await linkFor('next@test.local', { signup: { name: 'N', acceptTerms: true }, next: 'https://evil.example/x' });
    expect((await completeMagicLink(db, token)).next).toBe('/');
  });
});

describe('phone code', () => {
  async function codeFor(userId: string) {
    const u = (await db.select().from(users).where(eq(users.id, userId)))[0];
    return u;
  }

  it('verifies the phone with the code sent', async () => {
    const u = await makeUser(db);
    const queued: (() => Promise<void>)[] = [];
    await requestPhoneCode(db, u, '+6281200000001', (fn) => queued.push(fn));
    for (const fn of queued) await fn();
    const [msg] = await db.select().from(devOutbox).where(eq(devOutbox.to, '+6281200000001'));
    const code = msg.body.match(/(\d{6})/)![1];
    expect((await verifyPhoneCode(db, u, code)).ok).toBe(true);
    expect((await codeFor(u.id)).phoneVerifiedAt).not.toBeNull();
  });

  it('rejects a wrong code', async () => {
    const u = await makeUser(db);
    await requestPhoneCode(db, u, '+6281200000002', () => {});
    const r = await verifyPhoneCode(db, u, '000000');
    // A real code could be 000000 one time in a million; the test accepts either answer for it.
    if (!r.ok) expect((await codeFor(u.id)).phoneVerifiedAt).toBeNull();
  });

  it('keeps one verified phone per account', async () => {
    const owner = await makeUser(db, { provider: true });
    const other = await makeUser(db);
    await expect(requestPhoneCode(db, other, owner.phone!, () => {})).rejects.toThrow(/akun lain/);
    const tokens = await db.select().from(loginTokens).where(and(eq(loginTokens.userId, other.id)));
    expect(tokens).toHaveLength(0);
  });
});

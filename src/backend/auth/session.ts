/**
 * Sessions (backlog 1.1: stay signed in on the same device; log out). The cookie holds a random token; only its
 * SHA-256 is stored, so a database leak cannot be replayed. httpOnly (no script can read it), SameSite=Lax,
 * Secure in production. Blocked and deleted accounts resolve to no user, so they are signed out at once.
 */
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server';
import { getDb, type DbOrTx } from '../db/client';
import { sessions, users } from '../db/schema';
import { env } from '../env';

const COOKIE = 'jc_sid';
const SESSION_DAYS = 30;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export type SessionUser = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  phoneVerifiedAt: Date | null;
  city: string | null;
  role: 'member' | 'admin';
  mode: 'client' | 'provider';
  termsVersion: number | null;
  demo: boolean;
};

const sessionColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  phone: users.phone,
  phoneVerifiedAt: users.phoneVerifiedAt,
  city: users.city,
  role: users.role,
  mode: users.mode,
  termsVersion: users.termsVersion,
  demo: users.demo,
  blockedAt: users.blockedAt,
  deletedAt: users.deletedAt,
};

export async function createSession(db: DbOrTx, userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  // Expired sessions are swept at the next sign-in by anyone.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  setCookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: env.production(), path: '/', expires: expiresAt });
}

export async function destroySession() {
  const token = getCookie(COOKIE);
  if (token) await getDb().delete(sessions).where(eq(sessions.id, hashToken(token)));
  deleteCookie(COOKIE, { path: '/' });
}

/** Ends every session of a user (blocking, deletion). */
export async function endAllSessions(db: DbOrTx, userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

/** The signed-in user for this request, or null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const token = getCookie(COOKIE);
  if (!token) return null;
  const [row] = await getDb()
    .select(sessionColumns)
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!row || row.blockedAt || row.deletedAt) return null;
  const { blockedAt: _b, deletedAt: _d, ...user } = row;
  return user;
}

/** Loads a user as a session would see them (tests and sign-in). */
export async function loadSessionUser(db: DbOrTx, id: string): Promise<SessionUser | null> {
  const [row] = await db.select(sessionColumns).from(users).where(eq(users.id, id));
  if (!row || row.blockedAt || row.deletedAt) return null;
  const { blockedAt: _b, deletedAt: _d, ...user } = row;
  return user;
}

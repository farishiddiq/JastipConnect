/**
 * The public provider profile (/p/<id>, backlog 4.3) and the public trip view: no phone, email, address or bank
 * details reach anyone (1.4, 1.7), and drafts or removed trips are not listed.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { trips, users } from '../db/schema';
import { makeTrip, makeUser, testDb } from '../testing/db';
import { providerProfile, publicTrip } from '../views';

let db: Db;
beforeAll(async () => {
  db = await testDb();
});

const PRIVATE = /phone"|email|address|accountNumber|bankName|accountName/i;

describe('provider profile (4.3)', () => {
  it('shows the public card and open trips only, with no private fields', async () => {
    const provider = await makeUser(db, { provider: true });
    const open = await makeTrip(db, provider);
    const draft = await makeTrip(db, provider);
    await db.update(trips).set({ status: 'draft' }).where(eq(trips.id, draft.id));
    const removed = await makeTrip(db, provider);
    await db.update(trips).set({ removedAt: new Date() }).where(eq(trips.id, removed.id));

    const p = await providerProfile(db, provider.id);
    expect(p?.provider?.phoneVerified).toBe(true);
    expect(p?.trips.map((t) => t.id)).toEqual([open.id]);
    const json = JSON.stringify(p);
    expect(json).not.toMatch(PRIVATE);
    expect(json).not.toContain(provider.phone!);
    expect(json).not.toContain(provider.email!);
  });

  it('answers null for an unknown or deleted account', async () => {
    expect(await providerProfile(db, '00000000-0000-4000-8000-000000000000')).toBeNull();
    const gone = await makeUser(db, { provider: true });
    await db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, gone.id));
    expect(await providerProfile(db, gone.id)).toBeNull();
  });

  it('keeps the public trip free of private fields', async () => {
    const provider = await makeUser(db, { provider: true });
    const t = await makeTrip(db, provider);
    const json = JSON.stringify(await publicTrip(db, t));
    expect(json).not.toMatch(PRIVATE);
  });
});

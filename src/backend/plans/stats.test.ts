/** Provider statistics (Jastiper Pro): right counts, own data only, and nothing without an active Pro plan. */
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { SessionUser } from '../auth/session';
import type { Db } from '../db/client';
import { orders, purchases, usageEvents } from '../db/schema';
import { setSetting } from '../settings';
import { makeTrip, makeUser, testDb } from '../testing/db';
import { providerStats } from './stats';

let db: Db;
let admin: SessionUser;
beforeAll(async () => {
  db = await testDb();
  admin = await makeUser(db, { admin: true });
  await setSetting(db, 'paidPlansEnabled', true, admin.id);
});

const at = (days: number, minutes = 0) => new Date(Date.now() + days * 86_400_000 + minutes * 60_000);
const key = (days: number) => at(days).toISOString().slice(0, 10);
const pro = (u: SessionUser, expires = 10) =>
  db.insert(purchases).values({ userId: u.id, kind: 'pro', amountIdr: 99_000, method: 'qris', expiresAt: at(expires) });
const order = (tripId: string, buyerId: string, o: Partial<typeof orders.$inferInsert>) =>
  db.insert(orders).values({
    tripId, buyerId, kind: 'bagasi', declaredKg: 2, contents: ['makanan'], currency: 'SAR', amountDue: 60, agreedDeadline: key(8),
    recipientName: 'Ibu Sari', recipientPhone: '+6281311112222', recipientAddress: 'Jl. Melati 1', ...o,
  });

describe('provider statistics', () => {
  it('counts the period, the period before, and only the own trips', async () => {
    const me = await makeUser(db, { provider: true });
    const other = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    await pro(me);
    const mine = await makeTrip(db, me);
    const theirs = await makeTrip(db, other);
    const view = (tripId: string, d: number, n: number, name = 'listing_viewed') => db.insert(usageEvents).values(Array.from({ length: n }, () => ({ name, tripId, day: key(d) })));
    await view(mine.id, 0, 3);
    await view(mine.id, -6, 2);
    await view(mine.id, -7, 4); // the period before
    await view(mine.id, -20, 9); // before that
    await view(mine.id, 0, 1, 'share_clicked');
    await view(theirs.id, 0, 50);

    await order(mine.id, buyer.id, { status: 'delivered', createdAt: at(-3), acceptedAt: at(-3, 30), closedAt: at(-1), paymentStatus: 'paid', paidAt: at(-1) });
    await order(mine.id, buyer.id, { status: 'declined', createdAt: at(-2), closedAt: at(-2, 90), contents: ['makanan', 'barang'] });
    await order(mine.id, buyer.id, { status: 'expired', createdAt: at(-2), closedAt: at(-1) });
    await order(mine.id, buyer.id, { status: 'cancelled', createdAt: at(-1), closedAt: at(0), paymentStatus: 'paid', paidAt: at(0), amountDue: 500 });
    await order(mine.id, buyer.id, { status: 'shipped', createdAt: at(-10), acceptedAt: at(-9), paymentStatus: 'paid', paidAt: at(0), amountDue: 40 }); // older request, paid now
    await order(theirs.id, buyer.id, { status: 'delivered', createdAt: at(-1), acceptedAt: at(-1), paymentStatus: 'paid', paidAt: at(0), amountDue: 900 });

    const s = (await providerStats(db, me, 7))!;
    expect(s).toMatchObject({ views: 5, viewsBefore: 4, shares: 1, requests: 4, requestsBefore: 1, accepted: 1, delivered: 1, declined: 1, cancelled: 1, expired: 1, answerMinutes: 60 });
    expect(s.paid).toEqual([{ currency: 'SAR', amount: 100 }]);
    expect(s.categories).toEqual([{ key: 'makanan', n: 4 }, { key: 'barang', n: 1 }]);
    expect(s.perDay).toHaveLength(7);
    expect(s.perDay.reduce((n, d) => n + d.views, 0)).toBe(5);
    expect(s.perDay.at(-1)).toMatchObject({ day: key(0), views: 3 });
    expect(s.perTrip).toEqual([expect.objectContaining({ id: mine.id, views: 5, requests: 4, accepted: 1, paid: 100 })]);
    // No buyer data leaves with the numbers.
    expect(JSON.stringify(s)).not.toMatch(/Sari|Melati|\+62/);
    expect(JSON.stringify(s)).not.toContain(buyer.id);
  });

  it('never adds two currencies together', async () => {
    const me = await makeUser(db, { provider: true });
    const buyer = await makeUser(db);
    await pro(me);
    const t = await makeTrip(db, me);
    const paid = { status: 'delivered', acceptedAt: at(-1), paymentStatus: 'paid', paidAt: at(-1) } as const;
    await order(t.id, buyer.id, paid);
    await order(t.id, buyer.id, { ...paid, currency: 'IDR', amountDue: 250_000 });
    expect((await providerStats(db, me, 30))!.paid).toEqual([{ currency: 'IDR', amount: 250_000 }, { currency: 'SAR', amount: 60 }]);
  });

  it('gives nothing without Pro, with an expired Pro, on another plan, or while paid plans are off', async () => {
    const u = await makeUser(db, { provider: true });
    await makeTrip(db, u);
    expect(await providerStats(db, u, 7)).toBeNull();
    await db.insert(purchases).values({ userId: u.id, kind: 'promoted', amountIdr: 1, method: 'qris', expiresAt: at(5) });
    await pro(u, -1);
    expect(await providerStats(db, u, 7)).toBeNull();
    await db.update(purchases).set({ expiresAt: at(5) }).where(eq(purchases.userId, u.id));
    expect(await providerStats(db, u, 7)).toMatchObject({ views: 0, requests: 0, answerMinutes: null, paid: [], categories: [] });
    await setSetting(db, 'paidPlansEnabled', false, admin.id);
    expect(await providerStats(db, u, 7)).toBeNull();
    await setSetting(db, 'paidPlansEnabled', true, admin.id);
  });

  it('works for a Pro provider without trips', async () => {
    const u = await makeUser(db, { provider: true });
    await pro(u);
    expect(await providerStats(db, u, 84)).toMatchObject({ views: 0, perTrip: [] });
  });
});

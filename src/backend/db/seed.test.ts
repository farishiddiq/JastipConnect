/** The demo seed satisfies the schema checks and the order rules (backlog 1.2: the test site has consistent data). */
import { beforeAll, describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { kgLeft, STEPS } from '@/lib/domain/orders';
import { providerGaps } from '../auth/provider';
import { loadSessionUser } from '../auth/session';
import { testDb } from '../testing/db';
import { getSetting } from '../settings';
import type { Db } from './client';
import { orderEvents, orders, trips, users } from './schema';
import { resetAndSeed } from './seed';

let db: Db;
beforeAll(async () => {
  db = await testDb();
  await resetAndSeed(db);
  await resetAndSeed(db); // a second reset works on a full database
}, 60_000);

describe('demo seed', () => {
  it('has the accounts, the foundation trip codes and paid plans on', async () => {
    const all = await db.select().from(users);
    expect(all.filter((u) => u.role === 'admin')).toHaveLength(1);
    expect(all.filter((u) => u.mode === 'provider')).toHaveLength(5);
    expect(all.filter((u) => u.mode === 'client' && u.role === 'member')).toHaveLength(10);
    expect(all.every((u) => u.email?.endsWith('@demo.jastip.id') && u.demo)).toBe(true);
    const codes = (await db.select({ code: trips.code }).from(trips)).map((t) => t.code);
    expect(codes).toEqual(expect.arrayContaining(['RUHCGK01', 'JEDCGK01', 'SYDCGK01']));
    expect(await getSetting(db, 'paidPlansEnabled')).toBe(true);
    for (const p of all.filter((u) => u.mode === 'provider')) expect(await providerGaps(db, (await loadSessionUser(db, p.id))!)).toEqual([]);
  });

  it('has orders in every state, each with a timeline in step order', async () => {
    const list = await db.select().from(orders);
    const states = new Set(list.map((o) => o.status));
    for (const s of ['requested', 'accepted', 'dropped_off', 'weighed', 'bought', 'shipped', 'delivered', 'declined', 'cancelled', 'expired']) expect(states).toContain(s);
    for (const o of list) {
      const events = await db.select().from(orderEvents).where(eq(orderEvents.orderId, o.id)).orderBy(asc(orderEvents.at));
      expect(events[0].type).toBe('requested');
      const steps = events.map((e) => e.type).filter((t) => (STEPS[o.kind] as readonly string[]).includes(t));
      const idx = steps.map((t) => STEPS[o.kind].indexOf(t as never));
      expect(idx).toEqual([...idx].sort((a, b) => a - b));
      if ((STEPS[o.kind] as readonly string[]).includes(o.status)) expect(steps[steps.length - 1]).toBe(o.status);
      if (o.status !== 'requested' && o.status !== 'declined' && o.status !== 'cancelled' && o.status !== 'expired') expect(o.paymentDetailId).not.toBeNull();
      if (o.status === 'requested') expect(o.holdExpiresAt!.getTime()).toBeGreaterThan(Date.now());
      if (o.rating) expect(o.status).toBe('delivered');
    }
  });

  it('never overbooks a Bagasi trip and keeps deadlines before departure', async () => {
    for (const t of await db.select().from(trips)) {
      expect(t.deadline <= t.departureDate).toBe(true);
      if (t.kind !== 'bagasi') continue;
      const load = await db.select().from(orders).where(eq(orders.tripId, t.id));
      const k = kgLeft(t.totalKg!, load, new Date());
      expect(k.accepted + k.held).toBeLessThanOrEqual(t.totalKg!);
    }
  });
});

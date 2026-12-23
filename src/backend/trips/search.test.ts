/** Browsing trips: what a search matches, the order of the list, and no private fields for anyone. */
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { SessionUser } from '../auth/session';
import type { Db } from '../db/client';
import { items, purchases, settings, trips } from '../db/schema';
import { makeTrip, makeUser, testDb } from '../testing/db';
import { searchInput, searchTrips } from './search';

let db: Db;
let provider: SessionUser;
let star: SessionUser;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const find = async (input: Record<string, unknown> = {}) => (await searchTrips(db, searchInput.parse(input))).map((r) => r.trip.title);

async function named(owner: SessionUser, title: string, departs: number, kind: 'bagasi' | 'barang' = 'bagasi') {
  const t = await makeTrip(db, owner, kind);
  await db.update(trips).set({ title, departureDate: day(departs), arrivalDate: day(departs + 1), deadline: day(departs - 1) }).where(eq(trips.id, t.id));
  return t;
}

beforeAll(async () => {
  db = await testDb();
  provider = await makeUser(db, { provider: true });
  star = await makeUser(db, { provider: true });
  await named(provider, 'Soon', 5);
  const boosted = await named(provider, 'Boosted', 30);
  await named(star, 'Promoted', 20);
  const goods = await named(provider, 'Belanja Melbourne', 10, 'barang');
  const item = { tripId: goods.id, price: 4, category: 'makanan', subcategory: 'makanan.snacks', boughtIn: 'AU' as const };
  await db.insert(items).values([{ ...item, title: 'Tim Tam original' }, { ...item, title: 'Vegemite 100% asli', removedAt: new Date() }]);
  const paid = { amountIdr: 1, method: 'qris', expiresAt: new Date(Date.now() + 86_400_000) };
  await db.insert(purchases).values([
    { ...paid, userId: provider.id, kind: 'boost', tripId: boosted.id },
    { ...paid, userId: star.id, kind: 'promoted' },
    { ...paid, userId: provider.id, kind: 'promoted', expiresAt: new Date(Date.now() - 1000) },
  ]);
});

describe('searchTrips', () => {
  it('finds a trip by the name of an item on it, but not by a removed item', async () => {
    expect(await find({ q: 'tim tam' })).toEqual(['Belanja Melbourne']);
    expect(await find({ q: 'vegemite' })).toEqual([]);
    expect(await find({ q: '%' })).toEqual([]);
  });

  it('puts the soonest departure first, and paid placement above it only while paid plans are on', async () => {
    expect(await find()).toEqual(['Soon', 'Belanja Melbourne', 'Promoted', 'Boosted']);
    await db.insert(settings).values({ key: 'paidPlansEnabled', value: true });
    expect(await find()).toEqual(['Boosted', 'Promoted', 'Soon', 'Belanja Melbourne']);
    // The limit applies after the order: a boosted trip far ahead still makes a short list.
    expect(await find({ limit: 1 })).toEqual(['Boosted']);
  });

  it('shows no phone, email or bank details', async () => {
    const json = JSON.stringify(await searchTrips(db, searchInput.parse({})));
    expect(json).not.toMatch(/phone"|email|address|accountNumber|bankName|accountName/i);
    expect(json).not.toContain(provider.phone!);
  });
});

import { expect, test } from '@playwright/test';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Ctx } from '../src/backend/action';
import { track } from '../src/backend/audit';
import type { SessionUser } from '../src/backend/auth/session';
import * as schema from '../src/backend/db/schema';
import { safe } from '../src/backend/errors';
import { notifyUser } from '../src/backend/notify';
import { createRequest, kgLeftForTrip } from '../src/backend/orders/service';
import { day } from './helpers';

/**
 * Two buyers request the last kg at the same moment, against real Postgres (backlog 3.1, 4.12): two separate
 * connections run the order service in parallel; the trip row lock lets exactly one of them through.
 */
test('two buyers on the last kg: only one succeeds', async () => {
  process.loadEnvFile('.env.e2e');
  const url = process.env.DATABASE_URL!;
  expect(url).toContain('jastipconnect_e2e');
  const sqlA = postgres(url, { max: 1, onnotice: () => {} });
  const sqlB = postgres(url, { max: 1, onnotice: () => {} });
  const a = drizzle(sqlA, { schema });
  const b = drizzle(sqlB, { schema });
  try {
    const stamp = Date.now();
    const now = new Date();
    const [provider, buyer1, buyer2] = await a
      .insert(schema.users)
      .values([
        { name: 'Penyedia Paralel', email: `p${stamp}@e2e.local`, emailVerifiedAt: now, termsVersion: 0, termsAcceptedAt: now },
        { name: 'Klien A', email: `a${stamp}@e2e.local`, emailVerifiedAt: now, termsVersion: 0, termsAcceptedAt: now },
        { name: 'Klien B', email: `b${stamp}@e2e.local`, emailVerifiedAt: now, termsVersion: 0, termsAcceptedAt: now },
      ])
      .returning();
    const [trip] = await a
      .insert(schema.trips)
      .values({
        code: `P${String(stamp).slice(-7)}`,
        ownerId: provider.id,
        kind: 'bagasi',
        status: 'open',
        title: 'Kg terakhir',
        originCity: 'Riyadh',
        originCountry: 'SA',
        destinationCity: 'Jakarta',
        destinationCountry: 'ID',
        departureDate: day(10),
        arrivalDate: day(11),
        deadline: day(8),
        currency: 'SAR',
        totalKg: 5,
        pricePerKg: 30,
        acceptedCategories: ['makanan'],
        prohibitedAckAt: now,
        publishedAt: now,
      })
      .returning();

    const asUser = (u: typeof provider): SessionUser => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      phoneVerifiedAt: u.phoneVerifiedAt,
      city: u.city,
      role: u.role,
      mode: u.mode,
      termsVersion: u.termsVersion,
      demo: u.demo,
    });
    const request = (db: typeof a, u: typeof provider) =>
      safe(() =>
        db.transaction(async (tx) => {
          const ctx = {
            user: asUser(u),
            db: tx,
            ip: null,
            afterCommit: () => {},
            notify: (userId: string, n: Parameters<typeof notifyUser>[2]) => notifyUser(tx, userId, n, () => {}),
            audit: async () => {},
            track: (name: Parameters<typeof track>[1], tripId?: string | null) => track(tx, name, tripId),
          } as unknown as Ctx;
          return createRequest(ctx, {
            kind: 'bagasi',
            tripId: trip.id,
            declaredKg: 5,
            contents: ['makanan'],
            note: null,
            recipientName: 'Penerima',
            recipientPhone: '+6281311112222',
            recipientAddress: 'Jakarta',
          });
        }),
      );

    const results = await Promise.all([request(a, buyer1), request(b, buyer2)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ ok: false, code: 'over_capacity' });
    expect((await kgLeftForTrip(a, trip)).left).toBe(0);
  } finally {
    await sqlA.end();
    await sqlB.end();
  }
});

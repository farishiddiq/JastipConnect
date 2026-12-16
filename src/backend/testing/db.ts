/**
 * A real Postgres for tests, in-process (PGlite), migrated with the app's own migrations. Tests drive the server
 * modules as server functions do: `runAs(user, …)` for an action, or the module functions with `db`.
 * Migrating takes a moment, so make one database per test file (beforeAll).
 */
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { SessionUser } from '../auth/session';
import { useDbForTests, type Db } from '../db/client';
import * as schema from '../db/schema';

export async function testDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  const asDb = db as unknown as Db;
  useDbForTests(asDb);
  return asDb;
}

let seq = 0;

/** A user as a session would load them. `provider: true` gives a verified phone and payment details. */
export async function makeUser(db: Db, opts: { provider?: boolean; admin?: boolean; name?: string } = {}): Promise<SessionUser> {
  const n = ++seq;
  const now = new Date();
  const [u] = await db
    .insert(schema.users)
    .values({
      name: opts.name ?? `User ${n}`,
      email: `user${n}@test.local`,
      emailVerifiedAt: now,
      phone: opts.provider ? `+62811000${String(n).padStart(4, '0')}` : null,
      phoneVerifiedAt: opts.provider ? now : null,
      role: opts.admin ? 'admin' : 'member',
      termsVersion: 0,
      termsAcceptedAt: now,
    })
    .returning();
  if (opts.provider)
    await db.insert(schema.paymentDetails).values({ userId: u.id, bankName: 'BCA', accountName: u.name, accountNumber: '123', effectiveAt: now });
  return {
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
  };
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** An open trip owned by `owner`. Bagasi: 20 kg at 30 SAR/kg. */
export async function makeTrip(db: Db, owner: SessionUser, kind: 'bagasi' | 'barang' = 'bagasi') {
  const [t] = await db
    .insert(schema.trips)
    .values({
      code: `T${String(++seq).padStart(7, '0')}`,
      ownerId: owner.id,
      kind,
      status: 'open',
      title: 'Test trip',
      originCity: 'Riyadh',
      originCountry: 'SA',
      destinationCity: 'Jakarta',
      destinationCountry: 'ID',
      departureDate: day(10),
      arrivalDate: day(11),
      deadline: day(8),
      currency: 'SAR',
      totalKg: kind === 'bagasi' ? 20 : null,
      pricePerKg: kind === 'bagasi' ? 30 : null,
      acceptedCategories: ['makanan', 'barang'],
      prohibitedAckAt: new Date(),
      publishedAt: new Date(),
    })
    .returning();
  return t;
}

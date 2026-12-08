/**
 * Demo data for the test site (backlog 1.2). `npm run db:seed` resets and seeds the database in DATABASE_URL;
 * the Reset button calls the same `resetAndSeed`, and only on a DEMO_MODE site. Never run against the live database.
 *
 * Foundation seed: one admin, two providers (Bagasi and Barang), two buyers, one trip each. The full demo
 * (legacy/src/data/seed.ts: 5 providers, 10 clients, a month of orders in every state) is ported by the
 * platform workstream (docs/go-live-plan.md).
 */
import { sql } from 'drizzle-orm';
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import type { Db } from './client';
import { items, paymentDetails, trips, users } from './schema';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

export async function resetAndSeed(db: Db) {
  const tables = await db.execute<{ tablename: string }>(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  );
  const names = (tables as unknown as { tablename: string }[]).map((t) => `"${t.tablename}"`).join(', ');
  if (names) await db.execute(sql.raw(`truncate ${names} restart identity cascade`));

  const now = new Date();
  const [admin, ahmad, nadia, aisyah, budi] = await db
    .insert(users)
    .values([
      { name: 'Admin Demo', email: 'admin@demo.jastip.id', emailVerifiedAt: now, role: 'admin', demo: true, termsVersion: 0, termsAcceptedAt: now },
      {
        name: 'Ahmad Fauzi',
        email: 'ahmad@demo.jastip.id',
        emailVerifiedAt: now,
        phone: '+966501234567',
        phoneVerifiedAt: now,
        city: 'Riyadh',
        mode: 'provider',
        demo: true,
        termsVersion: 0,
        termsAcceptedAt: now,
      },
      {
        name: 'Nadia Rahma',
        email: 'nadia@demo.jastip.id',
        emailVerifiedAt: now,
        phone: '+966551234567',
        phoneVerifiedAt: now,
        city: 'Jeddah',
        mode: 'provider',
        demo: true,
        termsVersion: 0,
        termsAcceptedAt: now,
      },
      { name: 'Aisyah Putri', email: 'aisyah@demo.jastip.id', emailVerifiedAt: now, phone: '+6281234567890', city: 'Jakarta', demo: true, termsVersion: 0, termsAcceptedAt: now },
      { name: 'Budi Santoso', email: 'budi@demo.jastip.id', emailVerifiedAt: now, phone: '+6281298765432', city: 'Bandung', demo: true, termsVersion: 0, termsAcceptedAt: now },
    ])
    .returning();
  void admin;
  void aisyah;
  void budi;

  await db.insert(paymentDetails).values([
    { userId: ahmad.id, bankName: 'Bank Syariah Indonesia', accountName: 'Ahmad Fauzi', accountNumber: '7123456789', effectiveAt: now },
    { userId: nadia.id, bankName: 'BCA', accountName: 'Nadia Rahma', accountNumber: '0123456789', effectiveAt: now },
  ]);

  await db.insert(trips).values({
    code: 'RUHCGK01',
    ownerId: ahmad.id,
    kind: 'bagasi',
    status: 'open',
    title: 'Bagasi kosong 20 kg Riyadh → Jakarta',
    originCity: 'Riyadh',
    originCountry: 'SA',
    destinationCity: 'Jakarta',
    destinationCountry: 'ID',
    departureDate: day(12),
    arrivalDate: day(13),
    deadline: day(10),
    currency: 'SAR',
    totalKg: 20,
    pricePerKg: 35,
    acceptedCategories: DEFAULT_CATEGORIES.filter((c) => c.key !== 'elektronik').map((c) => c.key),
    prohibitedAckAt: now,
    publishedAt: now,
  });

  const [barang] = await db
    .insert(trips)
    .values({
      code: 'JEDCGK01',
      ownerId: nadia.id,
      kind: 'barang',
      status: 'open',
      title: 'Kurma dan cokelat dari Jeddah',
      originCity: 'Jeddah',
      originCountry: 'SA',
      destinationCity: 'Jakarta',
      destinationCountry: 'ID',
      departureDate: day(9),
      arrivalDate: day(10),
      deadline: day(7),
      currency: 'SAR',
      prohibitedAckAt: now,
      publishedAt: now,
    })
    .returning();
  await db.insert(items).values([
    { tripId: barang.id, title: 'Kurma Ajwa 1 kg', price: 85, quantity: 10, category: 'makanan', subcategory: 'makanan.dates_and_dried_fruit', boughtIn: 'SA' },
    { tripId: barang.id, title: 'Cokelat Patchi 500 g', price: 120, category: 'makanan', subcategory: 'makanan.chocolate_and_sweets', boughtIn: 'SA' },
  ]);
}

// `npm run db:seed`
if (process.argv[1]?.replace(/\\/g, '/').endsWith('backend/db/seed.ts')) {
  const { getDb } = await import('./client');
  const url = new URL(process.env.DATABASE_URL ?? 'postgres://x');
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_MODE !== 'true') throw new Error('Refusing to seed a live database');
  await resetAndSeed(getDb());
  console.log(`Seeded ${url.pathname.slice(1)}.`);
  process.exit(0);
}

/**
 * Demo data for the test site (backlog 1.2). `npm run db:seed` resets and seeds the database in DATABASE_URL;
 * the Reset button calls the same `resetAndSeed`, and only on a DEMO_MODE site. Never run against the live database.
 *
 * Ported from the demo (src/data/seed.ts at commit 9482a4b): one month of activity. 5 providers (verified phones, payment
 * details) only post, 10 clients only order, 1 admin. Trips of both kinds on the Saudi and Australia corridors,
 * orders in every state with dates that agree with their trip (handover before departure, shipped after it) and no
 * trip overbooked; ratings, reports, purchases, partnership leads, saved listings and usage numbers.
 * The two foundation trips keep their codes RUHCGK01 (Bagasi) and JEDCGK01 (Barang): other workstreams use them.
 */
import { sql } from 'drizzle-orm';
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import { round2, STEPS, type OrderStatus } from '@/lib/domain/orders';
import type { Db } from './client';
import {
  items,
  media,
  messages,
  notifications,
  orderEvents,
  orders,
  partnerLeads,
  paymentDetails,
  purchases,
  reports,
  savedTrips,
  settings,
  trips,
  usageEvents,
  users,
} from './schema';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A moment `days` from now (negative: in the past), at the given local hour; fractions of a day allowed. */
const at = (days: number, hour?: number) => {
  const d = new Date(Date.now() + days * DAY);
  if (hour !== undefined) d.setHours(hour, 0, 0, 0);
  return d;
};
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
/** A 1×1 PNG: ticket proofs need a picture row; the demo never uses SVG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** A subcategory key from its backlog (English) name, the way DEFAULT_CATEGORIES builds keys; labels are Indonesian. */
function sub(category: string, name: string) {
  const key = `${category}.${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
  const c = DEFAULT_CATEGORIES.find((x) => x.key === category)!;
  if (!c.subcategories.some((s) => s.key === key)) throw new Error(`Unknown subcategory ${key}`);
  return key;
}

type Person = { key: string; name: string; city: string; joined: number; bio: string; phone?: string; bank?: [string, string] };

const PROVIDERS: Person[] = [
  { key: 'ahmad', name: 'Ahmad Fauzi', city: 'Riyadh', joined: -410, phone: '+966501234567', bank: ['Bank Syariah Indonesia', '7123456789'], bio: 'Bekerja di Riyadh sejak 2019, pulang ke Jakarta tiap 2-3 bulan. Bagasi longgar saya bagi untuk titipan teman-teman diaspora.' },
  { key: 'nadia', name: 'Nadia Rahma', city: 'Jeddah', joined: -300, phone: '+966551234567', bank: ['BCA', '0123456789'], bio: 'Personal shopper di Jeddah. Spesialis kurma, cokelat, dan fashion muslim.' },
  { key: 'siti', name: 'Siti Maryam', city: 'Madinah', joined: -520, phone: '+966563017712', bank: ['Bank Mandiri', '1370012345678'], bio: 'Mukimin di Madinah, sering pulang ke Jakarta dan Makassar. Amanah dan tepat waktu insyaAllah.' },
  { key: 'dewi', name: 'Dewi Lestari', city: 'Sydney', joined: -180, phone: '+61412550893', bank: ['BNI', '0987654321'], bio: 'Tinggal di Sydney, pulang ke Jakarta beberapa kali setahun. Bawa titipan dua arah.' },
  { key: 'andi', name: 'Andi Wijaya', city: 'Melbourne', joined: -45, phone: '+61433019274', bank: ['BRI', '002301234567509'], bio: 'Personal shopper baru di Melbourne. Titip produk Australia untuk keluarga di Indonesia.' },
];

const CLIENTS: Person[] = [
  { key: 'aisyah', name: 'Aisyah Putri', city: 'Jakarta', joined: -240, phone: '+6281234567890', bio: 'Ibu dua anak di Jakarta Selatan. Sering titip oleh-oleh dari Saudi dan Australia.' },
  { key: 'budi', name: 'Budi Santoso', city: 'Bandung', joined: -150, phone: '+6281298765432', bio: 'Engineer, keluarga di Bandung. Titip perlengkapan ibadah untuk orang tua.' },
  { key: 'rizky', name: 'Rizky Pratama', city: 'Surabaya', joined: -200, phone: '+6281311110001', bio: 'Pedagang oleh-oleh kecil di Surabaya.' },
  { key: 'fatimah', name: 'Fatimah Zahra', city: 'Riyadh', joined: -90, phone: '+966500000011', bio: 'Perawat di Riyadh. Kangen sambal dan bumbu rumah.' },
  { key: 'hendra', name: 'Hendra Gunawan', city: 'Sydney', joined: -120, phone: '+61400000012', bio: 'Mahasiswa S2 di Sydney, kirim oleh-oleh untuk orang tua di Jakarta.' },
  { key: 'maya', name: 'Maya Sari', city: 'Makassar', joined: -75, phone: '+6281311110002', bio: 'Guru di Makassar. Titip kurma dan sajadah untuk pengajian.' },
  { key: 'yusuf', name: 'Yusuf Hakim', city: 'Medan', joined: -60, phone: '+6281311110003', bio: 'Titip barang untuk keluarga di Medan.' },
  { key: 'lestari', name: 'Lestari Wulandari', city: 'Yogyakarta', joined: -110, phone: '+6281311110004', bio: 'Pemilik butik muslim kecil di Yogyakarta.' },
  { key: 'rahmat', name: 'Rahmat Hidayat', city: 'Semarang', joined: -20, phone: '+6281311110005', bio: 'Baru pertama kali pakai jastip.' },
  { key: 'nurul', name: 'Nurul Huda', city: 'Perth', joined: -130, phone: '+61400000013', bio: 'Tinggal di Perth, sering titip lewat jastiper Sydney.' },
];

type TripSpec = {
  code: string;
  owner: string;
  kind: 'bagasi' | 'barang';
  status: 'draft' | 'open' | 'closed' | 'completed';
  title: string;
  from: [string, 'SA' | 'ID' | 'AU'];
  to: [string, 'SA' | 'ID' | 'AU'];
  created: number;
  depart: number;
  deadline: number;
  arrive: number;
  currency: 'SAR' | 'IDR' | 'AUD';
  kg?: number;
  price?: number;
  accepted?: string[];
  ticket?: 'approved' | 'pending' | 'rejected';
  paidSlot?: boolean;
  notes?: string;
  views: number;
  items?: { title: string; price: number; qty?: number; cat: string; sub: string; bought: 'SA' | 'ID' | 'AU' }[];
};

const NO_ELEKTRONIK = ['hobi', 'barang', 'makanan', 'rempah'];

const TRIPS: TripSpec[] = [
  // Ahmad Fauzi: Riyadh, Bagasi, Pro
  { code: 'RUHCGK00', owner: 'ahmad', kind: 'bagasi', status: 'completed', title: 'Bagasi 20 kg pulang cuti', from: ['Riyadh', 'SA'], to: ['Jakarta', 'ID'], created: -30, depart: -18, deadline: -21, arrive: -17, currency: 'SAR', kg: 20, price: 25, accepted: NO_ELEKTRONIK, ticket: 'approved', views: 212, notes: 'Barang diserahkan terbuka untuk dicek, lalu saya packing ulang.' },
  { code: 'RUHCGK01', owner: 'ahmad', kind: 'bagasi', status: 'open', title: 'Bagasi kosong 20 kg Riyadh → Jakarta', from: ['Riyadh', 'SA'], to: ['Jakarta', 'ID'], created: -7, depart: 12, deadline: 10, arrive: 13, currency: 'SAR', kg: 20, price: 35, accepted: NO_ELEKTRONIK, ticket: 'approved', views: 168, notes: 'Titik serah di Riyadh: Olaya / Batha. Di Jakarta dikirim via ekspedisi lokal.' },
  // Nadia Rahma: Jeddah, Barang, Pro + Promoted
  {
    code: 'JEDCGK00', owner: 'nadia', kind: 'barang', status: 'completed', title: 'Abaya, pashmina dan attar (PO selesai)', from: ['Jeddah', 'SA'], to: ['Jakarta', 'ID'], created: -29, depart: -11, deadline: -14, arrive: -10, currency: 'SAR', views: 240,
    items: [
      { title: 'Pashmina silk', price: 45, qty: 15, cat: 'barang', sub: 'Clothing', bought: 'SA' },
      { title: 'Abaya hitam bordir', price: 180, qty: 5, cat: 'barang', sub: 'Clothing', bought: 'SA' },
      { title: 'Minyak attar non-alkohol 12 ml', price: 55, qty: 8, cat: 'barang', sub: 'Cosmetics and perfume', bought: 'SA' },
    ],
  },
  {
    code: 'JEDCGK01', owner: 'nadia', kind: 'barang', status: 'open', title: 'Kurma dan cokelat dari Jeddah', from: ['Jeddah', 'SA'], to: ['Jakarta', 'ID'], created: -8, depart: 9, deadline: 7, arrive: 10, currency: 'SAR', views: 191, notes: 'Bayar setelah barang dibelikan dan difoto.',
    items: [
      { title: 'Kurma Ajwa 1 kg', price: 85, qty: 10, cat: 'makanan', sub: 'Dates and dried fruit', bought: 'SA' },
      { title: 'Cokelat Patchi 500 g', price: 120, cat: 'makanan', sub: 'Chocolate and sweets', bought: 'SA' },
      { title: 'Kurma Sukari 1 kg', price: 40, qty: 12, cat: 'makanan', sub: 'Dates and dried fruit', bought: 'SA' },
      { title: 'Sajadah tebal Turki', price: 70, qty: 6, cat: 'barang', sub: 'Worship supplies', bought: 'SA' },
    ],
  },
  // Siti Maryam: Madinah, Bagasi, block of 5 slots
  { code: 'MEDCGK01', owner: 'siti', kind: 'bagasi', status: 'closed', title: 'Bagasi 18 kg setelah musim ziarah', from: ['Madinah', 'SA'], to: ['Jakarta', 'ID'], created: -26, depart: -8, deadline: -10, arrive: -7, currency: 'SAR', kg: 18, price: 20, accepted: NO_ELEKTRONIK, ticket: 'approved', views: 187 },
  { code: 'MEDUPG01', owner: 'siti', kind: 'bagasi', status: 'open', title: 'Bagasi 12 kg ke Makassar', from: ['Madinah', 'SA'], to: ['Makassar', 'ID'], created: -5, depart: 6, deadline: 4, arrive: 7, currency: 'SAR', kg: 12, price: 22, accepted: ['makanan', 'barang'], ticket: 'pending', views: 96 },
  // Dewi Lestari: Sydney, Bagasi, Promoted + one paid slot (Australia corridor)
  { code: 'SYDCGK00', owner: 'dewi', kind: 'bagasi', status: 'completed', title: 'Bagasi Sydney 23 kg', from: ['Sydney', 'AU'], to: ['Jakarta', 'ID'], created: -30, depart: -12, deadline: -15, arrive: -11, currency: 'AUD', kg: 23, price: 25, accepted: ['makanan', 'barang', 'hobi'], ticket: 'approved', views: 158 },
  { code: 'SYDCGK01', owner: 'dewi', kind: 'bagasi', status: 'open', title: 'Bagasi Sydney 23 kg, Desember', from: ['Sydney', 'AU'], to: ['Jakarta', 'ID'], created: -6, depart: 20, deadline: 16, arrive: 21, currency: 'AUD', kg: 23, price: 25, accepted: ['makanan', 'barang', 'hobi'], ticket: 'rejected', views: 121 },
  { code: 'CGKSYD01', owner: 'dewi', kind: 'bagasi', status: 'open', title: 'Balik ke Sydney, 15 kg', from: ['Jakarta', 'ID'], to: ['Sydney', 'AU'], created: -2, depart: 45, deadline: 40, arrive: 46, currency: 'IDR', kg: 15, price: 180_000, accepted: ['makanan', 'rempah', 'barang'], paidSlot: true, views: 39, notes: 'Patuhi aturan karantina Australia: tanpa daging, telur, susu segar, biji-bijian mentah.' },
  // Andi Wijaya: Melbourne, Barang, free plan at its limit
  {
    code: 'MELCGK01', owner: 'andi', kind: 'barang', status: 'open', title: 'Produk Australia, PO Melbourne', from: ['Melbourne', 'AU'], to: ['Jakarta', 'ID'], created: -10, depart: 17, deadline: 12, arrive: 18, currency: 'AUD', views: 88,
    items: [
      { title: 'Tim Tam original', price: 4, qty: 30, cat: 'makanan', sub: 'Snacks', bought: 'AU' },
      { title: 'Madu Manuka UMF 10+ 250 g', price: 32, qty: 6, cat: 'makanan', sub: 'Lainnya', bought: 'AU' },
      { title: 'Vegemite 220 g', price: 6, qty: 12, cat: 'makanan', sub: 'Lainnya', bought: 'AU' },
    ],
  },
  { code: 'MELSUB01', owner: 'andi', kind: 'bagasi', status: 'draft', title: 'Bagasi 10 kg ke Surabaya (draf)', from: ['Melbourne', 'AU'], to: ['Surabaya', 'ID'], created: -1, depart: 30, deadline: 26, arrive: 31, currency: 'AUD', kg: 10, price: 22, accepted: ['makanan', 'barang'], views: 0 },
];

/**
 * One order. Day offsets (fractions allowed) for each step reached: c created, a accepted, h handover (Bagasi:
 * weighed; dropped_off uses h too) or bought (Barang), s shipped, d delivered, end for declined/cancelled/expired.
 */
type OrderSpec = {
  trip: string;
  buyer: string;
  status: OrderStatus;
  c: number;
  kg?: number;
  contents?: string[];
  w?: number;
  item?: string;
  qty?: number;
  fee?: number;
  a?: number;
  h?: number;
  paid?: number;
  s?: number;
  d?: number;
  end?: number;
  reason?: string;
  rating?: number;
  buyerRating?: number;
  tracking?: string;
  note?: string;
};

const ORDERS: OrderSpec[] = [
  // RUHCGK00: finished trip
  { trip: 'RUHCGK00', buyer: 'aisyah', status: 'delivered', kg: 6, contents: ['makanan', 'hobi'], c: -29, a: -28, h: -22, w: 6.4, paid: -21.9, s: -18, d: -15, rating: 5, buyerRating: 5, tracking: 'JNE0012345678', note: 'Untuk ibu saya di Bekasi.' },
  { trip: 'RUHCGK00', buyer: 'budi', status: 'delivered', kg: 4, contents: ['barang'], c: -27, a: -26.9, h: -21, w: 4.3, paid: -20.9, s: -18, d: -15, rating: 4 },
  { trip: 'RUHCGK00', buyer: 'rizky', status: 'delivered', kg: 5, contents: ['makanan'], c: -26, a: -25.8, h: -21, w: 4.8, paid: -20, s: -18, d: -14, rating: 5, buyerRating: 4 },
  { trip: 'RUHCGK00', buyer: 'yusuf', status: 'declined', kg: 3, contents: ['barang'], c: -25, end: -24.8, reason: 'Parfum beralkohol tidak bisa saya bawa.' },
  // RUHCGK01: open, departs in 12 days
  { trip: 'RUHCGK01', buyer: 'aisyah', status: 'dropped_off', kg: 5, contents: ['makanan', 'barang'], c: -6, a: -5.9, h: -1 },
  { trip: 'RUHCGK01', buyer: 'yusuf', status: 'weighed', kg: 4, contents: ['barang'], c: -5, a: -4, h: -2, w: 3.9, paid: -1 },
  { trip: 'RUHCGK01', buyer: 'lestari', status: 'accepted', kg: 3, contents: ['barang'], c: -3, a: -2 },
  { trip: 'RUHCGK01', buyer: 'budi', status: 'requested', kg: 3, contents: ['barang'], c: -5 / 24 },
  { trip: 'RUHCGK01', buyer: 'rahmat', status: 'cancelled', kg: 2, contents: ['makanan'], c: -4, end: -3 },
  // JEDCGK00: finished pre-order
  { trip: 'JEDCGK00', buyer: 'lestari', status: 'delivered', item: 'Pashmina silk', qty: 4, fee: 20, c: -27, a: -26, h: -16, paid: -15.9, s: -11, d: -9, rating: 5, buyerRating: 5, note: 'Warna navy dan mocca.' },
  { trip: 'JEDCGK00', buyer: 'aisyah', status: 'delivered', item: 'Minyak attar non-alkohol 12 ml', qty: 1, fee: 10, c: -25, a: -24.8, h: -16, paid: -15, s: -11, d: -9, rating: 4 },
  { trip: 'JEDCGK00', buyer: 'yusuf', status: 'cancelled', item: 'Abaya hitam bordir', qty: 2, c: -22, end: -21 },
  // JEDCGK01: open pre-order
  { trip: 'JEDCGK01', buyer: 'rizky', status: 'requested', item: 'Kurma Ajwa 1 kg', qty: 2, c: -8 / 24 },
  { trip: 'JEDCGK01', buyer: 'aisyah', status: 'accepted', item: 'Cokelat Patchi 500 g', qty: 1, fee: 15, c: -3, a: -2, note: 'Kalau ada, Patchi varian dark.' },
  { trip: 'JEDCGK01', buyer: 'lestari', status: 'bought', item: 'Kurma Sukari 1 kg', qty: 4, fee: 20, c: -6, a: -5, h: -1, paid: -2 / 24 },
  // MEDCGK01: departed, orders on their way
  { trip: 'MEDCGK01', buyer: 'budi', status: 'delivered', kg: 5, contents: ['makanan'], c: -24, a: -23, h: -12, w: 5, paid: -11.9, s: -8, d: -6, rating: 5, buyerRating: 5 },
  { trip: 'MEDCGK01', buyer: 'maya', status: 'delivered', kg: 4, contents: ['makanan', 'barang'], c: -22, a: -21, h: -11, w: 4.2, paid: -10, s: -8, d: -5, rating: 4 },
  { trip: 'MEDCGK01', buyer: 'rahmat', status: 'shipped', kg: 3, contents: ['barang'], c: -20, a: -19, h: -11, w: 3.1, paid: -10, s: -8, tracking: 'JNE0098765432' },
  { trip: 'MEDCGK01', buyer: 'rizky', status: 'expired', kg: 5, contents: ['makanan'], c: -16, end: -15 },
  // MEDUPG01: open, departs in 6 days
  { trip: 'MEDUPG01', buyer: 'maya', status: 'weighed', kg: 5, contents: ['makanan', 'barang'], c: -4, a: -3, h: -0.2, w: 4.6 },
  { trip: 'MEDUPG01', buyer: 'aisyah', status: 'requested', kg: 2, contents: ['makanan'], c: -2 / 24, note: 'Kurma Ajwa untuk mertua di Makassar.' },
  { trip: 'MEDUPG01', buyer: 'rizky', status: 'declined', kg: 4, contents: ['makanan'], c: -3.5, end: -3, reason: 'Kuota kurma curah sudah penuh.' },
  // SYDCGK00: Australia corridor, finished
  { trip: 'SYDCGK00', buyer: 'hendra', status: 'delivered', kg: 6, contents: ['makanan'], c: -28, a: -27, h: -16, w: 6.2, paid: -15.9, s: -12, d: -9, rating: 5, buyerRating: 5 },
  { trip: 'SYDCGK00', buyer: 'nurul', status: 'delivered', kg: 4, contents: ['barang'], c: -26, a: -25, h: -15, w: 3.8, paid: -14.9, s: -12, d: -9, rating: 5 },
  { trip: 'SYDCGK00', buyer: 'aisyah', status: 'delivered', kg: 3, contents: ['makanan'], c: -25, a: -24, h: -15, w: 2.8, paid: -14, s: -12, d: -8, rating: 4, buyerRating: 5 },
  // SYDCGK01: open
  { trip: 'SYDCGK01', buyer: 'hendra', status: 'accepted', kg: 5, contents: ['barang', 'hobi'], c: -3, a: -2 },
  { trip: 'SYDCGK01', buyer: 'nurul', status: 'requested', kg: 3, contents: ['makanan'], c: -15 / 24 },
  { trip: 'SYDCGK01', buyer: 'lestari', status: 'declined', kg: 4, contents: ['barang'], c: -5.5, end: -5, reason: 'Jadwal tidak cocok.' },
  // CGKSYD01: Jakarta → Sydney
  { trip: 'CGKSYD01', buyer: 'hendra', status: 'requested', kg: 4, contents: ['rempah', 'makanan'], c: -1 / 24, note: 'Sambal botol dan bumbu rendang kemasan pabrik.' },
  // MELCGK01: Andi's pre-order
  { trip: 'MELCGK01', buyer: 'yusuf', status: 'requested', item: 'Tim Tam original', qty: 6, c: -20 / 24 },
  { trip: 'MELCGK01', buyer: 'rahmat', status: 'accepted', item: 'Madu Manuka UMF 10+ 250 g', qty: 1, fee: 3, c: -3, a: -2, note: 'Berapa harga Manuka-nya?' },
];

const EVENT_TITLE: Partial<Record<string, string>> = {
  accepted: 'Request diterima',
  declined: 'Request ditolak',
  dropped_off: 'Order diserahkan',
  weighed: 'Titipan ditimbang',
  bought: 'Order sudah dibeli',
  shipped: 'Order dikirim',
  delivered: 'Order sampai',
  expired: 'Request kedaluwarsa',
  paid: 'Pembayaran diterima',
};

export async function resetAndSeed(db: Db) {
  const tables = await db.execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public' and tablename not like '__drizzle%'`);
  // postgres-js returns the rows; PGlite (tests) returns { rows }.
  const list = (Array.isArray(tables) ? tables : (tables as unknown as { rows: { tablename: string }[] }).rows) as { tablename: string }[];
  const names = list.map((t) => `"${t.tablename}"`).join(', ');
  if (names) await db.execute(sql.raw(`truncate ${names} restart identity cascade`));

  // ── People ──
  const person = (p: Person, provider: boolean) => ({
    name: p.name,
    email: `${p.key}@demo.jastip.id`,
    emailVerifiedAt: at(p.joined),
    phone: p.phone ?? null,
    phoneVerifiedAt: provider ? at(p.joined + 1) : null,
    city: p.city,
    bio: p.bio,
    mode: provider ? ('provider' as const) : ('client' as const),
    demo: true,
    termsVersion: 0,
    termsAcceptedAt: at(p.joined),
    createdAt: at(p.joined),
  });
  const rows = await db
    .insert(users)
    .values([
      { name: 'Admin Demo', email: 'admin@demo.jastip.id', emailVerifiedAt: at(-500), city: 'Jakarta', role: 'admin' as const, demo: true, termsVersion: 0, termsAcceptedAt: at(-500), createdAt: at(-500) },
      ...PROVIDERS.map((p) => person(p, true)),
      ...CLIENTS.map((p) => person(p, false)),
    ])
    .returning({ id: users.id, email: users.email });
  const uid = (key: string) => rows.find((r) => r.email === `${key}@demo.jastip.id`)!.id;
  const adminId = uid('admin');

  const pd = new Map<string, string>();
  for (const p of PROVIDERS) {
    const [row] = await db
      .insert(paymentDetails)
      .values({ userId: uid(p.key), bankName: p.bank![0], accountName: p.name, accountNumber: p.bank![1], effectiveAt: at(p.joined + 1), createdAt: at(p.joined + 1) })
      .returning({ id: paymentDetails.id });
    pd.set(p.key, row.id);
  }
  // A pending change, to show the 24-hour lock on Nadia's profile (open orders keep the old details).
  await db.insert(paymentDetails).values({ userId: uid('nadia'), bankName: 'Bank Syariah Indonesia', accountName: 'Nadia Rahma', accountNumber: '7788990011', effectiveAt: at(20 / 24), createdAt: at(-4 / 24) });

  // ── Trips and items ──
  const tripRow = new Map<string, { id: string; spec: TripSpec; items: Map<string, { id: string; price: number }> }>();
  for (const t of TRIPS) {
    const ownerId = uid(t.owner);
    const ticketProofId = t.ticket
      ? (await db.insert(media).values({ ownerId, kind: 'ticket', mime: 'image/png', data: PNG }).returning({ id: media.id }))[0].id
      : null;
    const [row] = await db
      .insert(trips)
      .values({
        code: t.code,
        ownerId,
        kind: t.kind,
        status: t.status,
        title: t.title,
        originCity: t.from[0],
        originCountry: t.from[1],
        destinationCity: t.to[0],
        destinationCountry: t.to[1],
        departureDate: day(t.depart),
        arrivalDate: day(t.arrive),
        deadline: day(t.deadline),
        currency: t.currency,
        totalKg: t.kg ?? null,
        pricePerKg: t.price ?? null,
        acceptedCategories: t.accepted ?? [],
        prohibitedAckAt: at(t.created),
        notes: t.notes ?? null,
        ticketProofId,
        ticketStatus: t.ticket ?? 'none',
        ticketReviewedAt: t.ticket && t.ticket !== 'pending' ? at(t.created + 1) : null,
        ticketReviewedBy: t.ticket && t.ticket !== 'pending' ? adminId : null,
        ticketNote: t.ticket === 'rejected' ? 'Tanggal di tiket tidak sama dengan tanggal berangkat trip.' : null,
        paidSlot: t.paidSlot ?? false,
        viewCount: t.views,
        publishedAt: t.status === 'draft' ? null : at(t.created),
        closedAt: t.status === 'closed' ? at(t.depart) : null,
        completedAt: t.status === 'completed' ? at(t.arrive + 2) : null,
        createdAt: at(t.created),
        updatedAt: at(t.created),
      })
      .returning({ id: trips.id });
    const itemMap = new Map<string, { id: string; price: number }>();
    for (const it of t.items ?? []) {
      const [ir] = await db
        .insert(items)
        .values({ tripId: row.id, title: it.title, price: it.price, quantity: it.qty ?? null, category: it.cat, subcategory: sub(it.cat, it.sub), boughtIn: it.bought, createdAt: at(t.created) })
        .returning({ id: items.id });
      itemMap.set(it.title, { id: ir.id, price: it.price });
    }
    tripRow.set(t.code, { id: row.id, spec: t, items: itemMap });
  }

  // ── Orders, their timeline, the bell and a little chat ──
  const usage: { name: string; tripId: string | null; day: string }[] = [];
  const dayOf = (d: Date) => d.toISOString().slice(0, 10);
  const recent = (d: Date) => Date.now() - d.getTime() < 36 * HOUR;
  for (const o of ORDERS) {
    const t = tripRow.get(o.trip)!;
    const spec = t.spec;
    const providerId = uid(spec.owner);
    const buyerId = uid(o.buyer);
    const buyer = CLIENTS.find((c) => c.key === o.buyer)!;
    const steps = STEPS[spec.kind];
    const reached = (s: OrderStatus) => steps.includes(o.status) && steps.indexOf(o.status) >= steps.indexOf(s);
    const created = at(o.c);
    const item = o.item ? t.items.get(o.item)! : null;
    const itemPrice = item ? round2(item.price * (o.qty ?? 1)) : null;
    const amountDue =
      spec.kind === 'bagasi' ? round2((o.w ?? o.kg!) * spec.price!) : round2((itemPrice ?? 0) + (reached('accepted') ? (o.fee ?? 0) : 0));
    const accepted = reached('accepted');
    const ended = ['delivered', 'declined', 'cancelled', 'expired'].includes(o.status);
    const last = at(o.end ?? o.d ?? o.s ?? o.h ?? o.a ?? o.c);
    const [row] = await db
      .insert(orders)
      .values({
        tripId: t.id,
        buyerId,
        kind: spec.kind,
        status: o.status,
        declaredKg: o.kg ?? null,
        contents: o.contents ?? null,
        itemId: item?.id ?? null,
        quantity: item ? (o.qty ?? 1) : null,
        note: o.note ?? null,
        recipientName: buyer.name,
        recipientPhone: buyer.phone!,
        recipientAddress: `Jl. Contoh No. ${ORDERS.indexOf(o) + 1}, ${buyer.city}`,
        holdExpiresAt: o.status === 'requested' ? new Date(created.getTime() + 24 * HOUR) : null,
        actualKg: o.w ?? null,
        handoverAt: spec.kind === 'bagasi' && o.h !== undefined ? at(o.h) : null,
        boughtAt: spec.kind === 'barang' && o.h !== undefined ? at(o.h) : null,
        currency: spec.currency,
        pricePerKg: spec.kind === 'bagasi' ? spec.price! : null,
        agreedDeadline: day(spec.deadline),
        itemPrice,
        fee: spec.kind === 'barang' && accepted ? (o.fee ?? 0) : null,
        amountDue,
        paymentStatus: o.paid !== undefined ? 'paid' : 'unpaid',
        paidAt: o.paid !== undefined ? at(o.paid) : null,
        paymentDetailId: accepted ? pd.get(spec.owner)! : null,
        paymentNote: o.paid !== undefined ? 'Sudah transfer, terima kasih.' : null,
        trackingNumber: o.tracking ?? null,
        rating: o.rating ?? null,
        ratedAt: o.rating ? at(o.d! + 0.5) : null,
        buyerRating: o.buyerRating ?? null,
        buyerRatedAt: o.buyerRating ? at(o.d! + 0.6) : null,
        acceptedAt: o.a !== undefined ? at(o.a) : null,
        closedAt: ended ? last : null,
        shippedAt: o.s !== undefined ? at(o.s) : null,
        deliveredAt: o.d !== undefined ? at(o.d) : null,
        createdAt: created,
        updatedAt: last,
      })
      .returning({ id: orders.id });
    const link = `/orders/${row.id}`;

    const events: { type: string; at: Date; actor: string | null; data?: Record<string, unknown> }[] = [{ type: 'requested', at: created, actor: buyerId }];
    if (o.a !== undefined) events.push({ type: 'accepted', at: at(o.a), actor: providerId, data: { amountDue } });
    if (spec.kind === 'bagasi' && reached('dropped_off')) events.push({ type: 'dropped_off', at: at(o.h! - (reached('weighed') ? 0.02 : 0)), actor: providerId });
    if (spec.kind === 'bagasi' && reached('weighed'))
      events.push({ type: 'weighed', at: at(o.h!), actor: providerId, data: { declaredKg: o.kg!, actualKg: o.w!, difference: round2(o.w! - o.kg!), amountDue } });
    if (spec.kind === 'barang' && reached('bought')) events.push({ type: 'bought', at: at(o.h!), actor: providerId, data: { itemPrice, amountDue } });
    if (o.paid !== undefined) events.push({ type: 'paid', at: at(o.paid), actor: providerId });
    if (o.s !== undefined) events.push({ type: 'shipped', at: at(o.s), actor: providerId });
    if (o.d !== undefined) events.push({ type: 'delivered', at: at(o.d), actor: providerId });
    if (o.rating) events.push({ type: 'rated', at: at(o.d! + 0.5), actor: buyerId, data: { rating: o.rating } });
    if (o.status === 'declined') events.push({ type: 'declined', at: at(o.end!), actor: providerId, data: o.reason ? { reason: o.reason } : undefined });
    if (o.status === 'cancelled') events.push({ type: 'cancelled', at: at(o.end!), actor: buyerId });
    if (o.status === 'expired') events.push({ type: 'expired', at: at(o.end!), actor: null });
    events.sort((x, y) => x.at.getTime() - y.at.getTime());
    await db.insert(orderEvents).values(events.map((e) => ({ orderId: row.id, actorId: e.actor, type: e.type, data: e.data ?? null, at: e.at })));

    const bell: (typeof notifications.$inferInsert)[] = [{ userId: providerId, title: 'Request baru', body: `${buyer.name} mengirim request untuk "${spec.title}".`, link, createdAt: created, readAt: recent(created) ? null : created }];
    for (const e of events) {
      const title = EVENT_TITLE[e.type];
      if (!title || e.actor === buyerId) continue;
      bell.push({ userId: buyerId, title, body: `"${spec.title}"${e.type === 'declined' && o.reason ? `. Alasan: ${o.reason}` : ''}`, link, createdAt: e.at, readAt: recent(e.at) ? null : e.at });
    }
    if (o.status === 'cancelled') bell.push({ userId: providerId, title: 'Order dibatalkan', body: `${buyer.name} membatalkan order di "${spec.title}".`, link, createdAt: at(o.end!), readAt: at(o.end!) });
    await db.insert(notifications).values(bell);

    if (o.note) {
      await db.insert(messages).values({ orderId: row.id, senderId: buyerId, body: `Halo, ${o.note}`, createdAt: new Date(created.getTime() + 60_000) });
      if (o.a !== undefined) await db.insert(messages).values({ orderId: row.id, senderId: providerId, body: 'Siap, insyaAllah. Kabar selanjutnya saya kirim di sini.', createdAt: new Date(at(o.a).getTime() - 30 * 60_000) });
    }

    usage.push({ name: 'request_created', tripId: t.id, day: dayOf(created) });
    if (o.a !== undefined) usage.push({ name: 'request_accepted', tripId: t.id, day: dayOf(at(o.a)) });
    if (o.d !== undefined) usage.push({ name: 'order_delivered', tripId: t.id, day: dayOf(at(o.d)) });
  }

  // ── Kept extras: plans, reports, leads, saved listings ──
  const trip = (code: string) => tripRow.get(code)!.id;
  await db.insert(purchases).values([
    { userId: uid('ahmad'), kind: 'pro', amountIdr: 99_000, method: 'qris', createdAt: at(-28, 21), expiresAt: at(2) },
    { userId: uid('nadia'), kind: 'pro', amountIdr: 99_000, method: 'va', createdAt: at(-20, 9), expiresAt: at(10) },
    { userId: uid('nadia'), kind: 'promoted', amountIdr: 150_000, method: 'va', createdAt: at(-20, 10), expiresAt: at(10) },
    { userId: uid('nadia'), kind: 'boost', tripId: trip('JEDCGK00'), amountIdr: 25_000, method: 'card', createdAt: at(-24, 10), expiresAt: at(-17) },
    { userId: uid('siti'), kind: 'nff_block', amountIdr: 200_000, method: 'va', credits: 5, createdAt: at(-25, 14) },
    { userId: uid('dewi'), kind: 'nff_single', amountIdr: 50_000, method: 'qris', credits: 1, createdAt: at(-2, 20) },
    { userId: uid('dewi'), kind: 'promoted', amountIdr: 150_000, method: 'qris', createdAt: at(-6, 19), expiresAt: at(24) },
    { userId: uid('ahmad'), kind: 'boost', tripId: trip('RUHCGK01'), amountIdr: 25_000, method: 'qris', createdAt: at(-3, 20), expiresAt: at(4) },
    { userId: uid('nadia'), kind: 'boost', tripId: trip('JEDCGK01'), amountIdr: 25_000, method: 'card', createdAt: at(-2, 8), expiresAt: at(5) },
    { userId: uid('ahmad'), kind: 'pro', amountIdr: 99_000, method: 'qris', createdAt: at(-1, 7), expiresAt: at(32) },
  ]);
  await db.insert(reports).values([
    { reporterId: uid('rizky'), targetType: 'trip', targetId: trip('JEDCGK01'), reason: 'Informasi menyesatkan', note: 'Harga di deskripsi beda dengan di chat.', createdAt: at(-1, 16) },
    { reporterId: uid('ahmad'), targetType: 'user', targetId: uid('rahmat'), reason: 'Perilaku tidak sopan', note: 'Membatalkan mendadak lalu mengirim pesan kasar.', createdAt: at(-3, 12) },
    { reporterId: uid('lestari'), targetType: 'user', targetId: uid('andi'), reason: 'Spam', note: 'Menawarkan produk di luar pre-order lewat chat.', status: 'resolved', resolvedAt: at(-10), resolvedBy: adminId, createdAt: at(-12, 10) },
  ]);
  await db.insert(partnerLeads).values([
    { company: 'Kurma Al-Madinah', contactName: 'Rina', contact: 'rina@contoh.id', message: 'Ingin kerja sama paket kurma untuk jastiper Saudi.', createdAt: at(-2, 11) },
    { company: 'Kirim Cepat Ekspedisi', contactName: 'Bayu', contact: '+62 811 0000 1234', message: 'Diskon ongkir lanjutan dari bandara untuk order JastipConnect.', createdAt: at(-9, 15) },
  ]);
  await db.insert(savedTrips).values([
    { userId: uid('aisyah'), tripId: trip('SYDCGK01') },
    { userId: uid('aisyah'), tripId: trip('JEDCGK01') },
    { userId: uid('hendra'), tripId: trip('CGKSYD01') },
    { userId: uid('fatimah'), tripId: trip('RUHCGK01') },
  ]);
  for (const a of rows) {
    if (a.email === 'admin@demo.jastip.id') continue;
    await db.insert(notifications).values({ userId: a.id, title: 'Selamat datang di JastipConnect', body: 'Baca panduan aman sebelum bertransaksi.', link: '/safety', readAt: at(-30), createdAt: at(-30) });
  }

  // ── Usage numbers (4.13): no personal data, only event, trip and day ──
  for (const p of [...PROVIDERS, ...CLIENTS]) if (p.joined >= -30) usage.push({ name: 'sign_up', tripId: null, day: day(p.joined) });
  for (const t of TRIPS) {
    const id = trip(t.code);
    if (t.created >= -30) usage.push({ name: 'trip_created', tripId: id, day: day(t.created) });
    if (t.status === 'draft') continue;
    // As many views as the trip shows, spread unevenly from the day it was posted to its deadline.
    const span = Math.min(0, t.deadline) - t.created + 1;
    for (let i = 0; i < t.views; i++) {
      const wave = Math.abs(Math.sin(i * 12.9898 + t.code.charCodeAt(3)) * 43758.5453) % 1;
      usage.push({ name: 'listing_viewed', tripId: id, day: day(t.created + Math.floor(wave * span)) });
    }
    for (let d = t.created; d < t.created + span; d += 3) usage.push({ name: 'share_clicked', tripId: id, day: day(d) });
  }
  await db.insert(usageEvents).values(usage);

  // The test site shows the paid features.
  await db.insert(settings).values({ key: 'paidPlansEnabled', value: true, updatedBy: adminId });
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

/**
 * Trips (backlog 2.1, 2.3, 2.4, 4.4, 4.9). A trip is drafted, then published (Open for orders), then Closed or
 * Completed. Publishing needs a ready provider (phone, terms, payment details) and respects the free limit,
 * which a bought slot or Pro lifts while paid plans are on (src/lib/domain/plans.ts).
 */
import { randomBytes } from 'node:crypto';
import { and, count, eq, isNull, notInArray } from 'drizzle-orm';
import { z } from 'zod';
import { isValidPair } from '@/lib/domain/categories';
import { formatDate } from '@/components/listing/format';
import { ENDED } from '@/lib/domain/orders';
import { activePurchase, slotCredits } from '@/lib/domain/plans';
import type { Ctx } from '../action';
import { ownTrip } from '../access';
import { providerGaps } from '../auth/provider';
import { items, orders, purchases, trips } from '../db/schema';
import { UserError } from '../errors';
import { country, currency, day, imageDataUrl, kg, money, optStr, str, videoDataUrl } from '../input';
import { saveMedia } from '../media';
import { itemTaken } from '../orders/service';
import { getSetting, getText } from '../settings';

export const tripInput = z
  .object({
    kind: z.enum(['bagasi', 'barang']),
    title: str(120),
    originCity: str(60),
    originCountry: country,
    destinationCity: str(60),
    destinationCountry: country,
    departureDate: day,
    arrivalDate: day,
    deadline: day,
    currency,
    totalKg: kg.nullable().optional(),
    pricePerKg: money.nullable().optional(),
    acceptedCategories: z.array(z.string().max(40)).max(40).default([]),
    acknowledgeProhibited: z.literal(true, { error: 'Centang pernyataan barang terlarang.' }),
    paymentDue: z.enum(['after_handover', 'after_shipping']).default('after_handover'),
    notes: optStr(2000),
    coverImage: imageDataUrl.nullable().optional(),
  })
  .superRefine((t, ctx) => {
    if (t.deadline > t.departureDate) ctx.addIssue({ code: 'custom', path: ['deadline'], message: 'Batas tidak boleh setelah tanggal berangkat.' });
    if (t.arrivalDate < t.departureDate) ctx.addIssue({ code: 'custom', path: ['arrivalDate'], message: 'Tanggal tiba tidak boleh sebelum berangkat.' });
    if (t.originCity === t.destinationCity && t.originCountry === t.destinationCountry)
      ctx.addIssue({ code: 'custom', path: ['destinationCity'], message: 'Asal dan tujuan sama.' });
    if (t.kind === 'bagasi' && (t.totalKg == null || t.pricePerKg == null))
      ctx.addIssue({ code: 'custom', path: ['totalKg'], message: 'Isi kg dan harga per kg.' });
  });
export type TripInput = z.input<typeof tripInput>;

export const itemInput = z.object({
  title: str(120),
  price: money,
  quantity: z.number().int().min(1).max(10_000).nullable().optional(),
  category: str(40),
  subcategory: str(80),
  boughtIn: country,
  image: imageDataUrl,
  video: videoDataUrl.nullable().optional(),
});
export type ItemInput = z.input<typeof itemInput>;

/** An edit of an item: the same fields; no image keeps the photo; video null removes it, absent keeps it. */
export const itemUpdateInput = itemInput.extend({
  image: imageDataUrl.nullable().optional(),
  video: videoDataUrl.nullable().optional(),
});
export type ItemUpdateInput = z.input<typeof itemUpdateInput>;

const newCode = () => randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 8).toUpperCase();
const today = () => new Date().toISOString().slice(0, 10);

async function checkCategories(ctx: Ctx, keys: string[]) {
  const list = await getSetting(ctx.db, 'categories');
  const unknown = keys.filter((k) => !list.some((c) => c.key === k));
  if (unknown.length) throw new UserError('Kategori tidak dikenal.');
}

function columns(t: z.output<typeof tripInput>) {
  return {
    title: t.title,
    originCity: t.originCity,
    originCountry: t.originCountry,
    destinationCity: t.destinationCity,
    destinationCountry: t.destinationCountry,
    departureDate: t.departureDate,
    arrivalDate: t.arrivalDate,
    deadline: t.deadline,
    currency: t.currency,
    totalKg: t.kind === 'bagasi' ? t.totalKg! : null,
    pricePerKg: t.kind === 'bagasi' ? t.pricePerKg! : null,
    acceptedCategories: t.kind === 'bagasi' ? [...new Set(t.acceptedCategories)] : [],
    paymentDue: t.paymentDue,
    notes: t.notes,
  };
}

/** Saves a draft. Anyone signed in may draft; publishing is where the provider checks apply. */
export async function createTrip(ctx: Ctx, input: z.output<typeof tripInput>) {
  if (input.deadline < today()) throw new UserError('Batas sudah lewat.');
  await checkCategories(ctx, input.acceptedCategories);
  const coverImageId = input.coverImage ? await saveMedia(ctx.db, ctx.user.id, 'trip', input.coverImage) : null;
  const [t] = await ctx.db
    .insert(trips)
    .values({ ...columns(input), code: newCode(), ownerId: ctx.user.id, kind: input.kind, prohibitedAckAt: new Date(), coverImageId })
    .returning({ id: trips.id, code: trips.code });
  await ctx.track('trip_created', t.id);
  return t;
}

/**
 * Edits a trip. Kind cannot change; total kg cannot drop below what is already accepted or held. Orders keep the price,
 * currency and deadline they were requested with (orders.pricePerKg, currency, agreedDeadline); new dates are told to
 * every buyer with an order in progress.
 */
export async function updateTrip(ctx: Ctx, tripId: string, input: z.output<typeof tripInput>, kgTaken: number) {
  const trip = await ownTrip(ctx.db, ctx.user, tripId);
  if (trip.kind !== input.kind) throw new UserError('Jenis trip tidak bisa diubah.');
  if (trip.status === 'completed') throw new UserError('Trip sudah selesai.');
  if (input.kind === 'bagasi' && input.totalKg! < kgTaken) throw new UserError(`Kg tidak bisa di bawah ${kgTaken} kg yang sudah dipesan.`);
  await checkCategories(ctx, input.acceptedCategories);
  const coverImageId = input.coverImage ? await saveMedia(ctx.db, ctx.user.id, 'trip', input.coverImage) : trip.coverImageId;
  await ctx.db.update(trips).set({ ...columns(input), coverImageId, prohibitedAckAt: new Date(), updatedAt: new Date() }).where(eq(trips.id, trip.id));

  if (trip.deadline === input.deadline && trip.departureDate === input.departureDate && trip.arrivalDate === input.arrivalDate) return;
  const running = await ctx.db
    .select({ id: orders.id, buyerId: orders.buyerId })
    .from(orders)
    .where(and(eq(orders.tripId, trip.id), notInArray(orders.status, [...ENDED])));
  for (const o of running)
    await ctx.notify(o.buyerId, {
      title: 'Tanggal trip berubah',
      body: `"${input.title}": batas ${formatDate(input.deadline)}, berangkat ${formatDate(input.departureDate)}, tiba ${formatDate(input.arrivalDate)}.`,
      link: `/orders/${o.id}`,
      email: true,
    });
}

/**
 * Opens a trip for orders. Refused unless the provider is ready (1.4, 1.6) and within the free limit (4.9).
 * Past the limit, a bought slot is used, or Pro lifts the limit, while paid plans are on.
 */
export async function publishTrip(ctx: Ctx, tripId: string) {
  const trip = await ownTrip(ctx.db, ctx.user, tripId);
  if (trip.removedAt) throw new UserError('Trip ini dihapus oleh admin.');
  if (trip.status === 'open') return;
  if (trip.status === 'completed') throw new UserError('Trip sudah selesai.');
  if (trip.deadline < today()) throw new UserError('Batas sudah lewat. Ubah tanggal dulu.');
  if ((await providerGaps(ctx.db, ctx.user)).length)
    throw new UserError('Lengkapi profil penyedia dulu: verifikasi nomor, setujui syarat, dan isi rekening.', 'provider_incomplete');
  if (trip.kind === 'barang') {
    const [{ n }] = await ctx.db.select({ n: count() }).from(items).where(and(eq(items.tripId, trip.id), isNull(items.removedAt)));
    if (!n) throw new UserError('Tambahkan minimal satu barang dulu.');
  }

  const limit = await getSetting(ctx.db, 'freeActiveTrips');
  const [{ n: open }] = await ctx.db
    .select({ n: count() })
    .from(trips)
    .where(and(eq(trips.ownerId, ctx.user.id), eq(trips.status, 'open'), eq(trips.paidSlot, false), isNull(trips.removedAt)));
  let paidSlot = false;
  if (open >= limit) {
    const paid = await getSetting(ctx.db, 'paidPlansEnabled');
    const mine = paid ? await ctx.db.select().from(purchases).where(eq(purchases.userId, ctx.user.id)) : [];
    if (paid && activePurchase(mine, ctx.user.id, 'pro')) {
      // Pro: no limit.
    } else {
      const [{ n: used }] = await ctx.db.select({ n: count() }).from(trips).where(and(eq(trips.ownerId, ctx.user.id), eq(trips.paidSlot, true)));
      if (paid && slotCredits(mine, used, ctx.user.id) > 0) paidSlot = true;
      else throw new UserError((await getText(ctx.db, 'free_limit')).body, 'free_limit');
    }
  }
  await ctx.db.update(trips).set({ status: 'open', paidSlot, publishedAt: trip.publishedAt ?? new Date(), closedAt: null, updatedAt: new Date() }).where(eq(trips.id, trip.id));
}

export async function closeTrip(ctx: Ctx, tripId: string) {
  const trip = await ownTrip(ctx.db, ctx.user, tripId);
  if (trip.status !== 'open') throw new UserError('Trip tidak sedang dibuka.');
  await ctx.db.update(trips).set({ status: 'closed', closedAt: new Date(), updatedAt: new Date() }).where(eq(trips.id, trip.id));
}

export async function completeTrip(ctx: Ctx, tripId: string) {
  const trip = await ownTrip(ctx.db, ctx.user, tripId);
  if (trip.status === 'draft') throw new UserError('Trip belum dipublikasikan.');
  await ctx.db.update(trips).set({ status: 'completed', completedAt: new Date(), updatedAt: new Date() }).where(eq(trips.id, trip.id));
}

/** Adds Barang items, several in one go (backlog 4.4). They show on the trip page at once. */
export async function addItems(ctx: Ctx, tripId: string, list: z.output<typeof itemInput>[]) {
  const trip = await ownTrip(ctx.db, ctx.user, tripId);
  if (trip.kind !== 'barang') throw new UserError('Barang hanya untuk trip Jastip Barang.');
  if (trip.status === 'completed' || trip.removedAt) throw new UserError('Trip sudah selesai.');
  const cats = await getSetting(ctx.db, 'categories');
  const ids: string[] = [];
  for (const it of list) {
    if (!isValidPair(cats, it.category, it.subcategory)) throw new UserError(`Kategori "${it.title}" tidak valid.`);
    const imageId = await saveMedia(ctx.db, ctx.user.id, 'item', it.image);
    const videoId = it.video ? await saveMedia(ctx.db, ctx.user.id, 'item_video', it.video) : null;
    const [row] = await ctx.db
      .insert(items)
      .values({ tripId: trip.id, title: it.title, price: it.price, quantity: it.quantity ?? null, category: it.category, subcategory: it.subcategory, boughtIn: it.boughtIn, imageId, videoId })
      .returning({ id: items.id });
    ids.push(row.id);
  }
  return ids;
}

/**
 * Edits an item (backlog 2.2: items in "Lainnya" are moved to a real category this way). Owner only. The quantity
 * cannot drop below what accepted orders already took (stock only caps what can be accepted, never reserves).
 */
export async function updateItem(ctx: Ctx, itemId: string, input: z.output<typeof itemUpdateInput>) {
  const [it] = await ctx.db.select().from(items).where(eq(items.id, itemId));
  if (!it) throw new UserError('Tidak ditemukan.');
  const trip = await ownTrip(ctx.db, ctx.user, it.tripId);
  if (it.removedAt) throw new UserError('Barang ini sudah dihapus.');
  if (trip.status === 'completed' || trip.removedAt) throw new UserError('Trip sudah selesai.');
  if (!isValidPair(await getSetting(ctx.db, 'categories'), input.category, input.subcategory)) throw new UserError('Kategori tidak valid.');
  if (input.quantity != null) {
    const taken = await itemTaken(ctx.db, it.id);
    if (input.quantity < taken) throw new UserError(`Jumlah tidak bisa di bawah ${taken} yang sudah diterima.`);
  }
  const imageId = input.image ? await saveMedia(ctx.db, ctx.user.id, 'item', input.image) : it.imageId;
  const videoId =
    input.video === undefined ? it.videoId : input.video === null ? null : await saveMedia(ctx.db, ctx.user.id, 'item_video', input.video);
  await ctx.db
    .update(items)
    .set({ title: input.title, price: input.price, quantity: input.quantity ?? null, category: input.category, subcategory: input.subcategory, boughtIn: input.boughtIn, imageId, videoId })
    .where(eq(items.id, it.id));
}

export async function removeItem(ctx: Ctx, itemId: string) {
  const [it] = await ctx.db.select().from(items).where(eq(items.id, itemId));
  if (!it) throw new UserError('Tidak ditemukan.');
  await ownTrip(ctx.db, ctx.user, it.tripId);
  await ctx.db.update(items).set({ removedAt: new Date() }).where(eq(items.id, itemId));
}

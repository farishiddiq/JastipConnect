/**
 * The order engine: every change to an order goes through here (backlog 3.1–3.5, 4.1, 4.5, 4.8, 4.11; the Day 0
 * flows in docs/flows). Each function takes an action context (one transaction, a signed-in user), checks that
 * the user is the right party (src/backend/access.ts), checks the status rule (src/lib/domain/orders.ts), writes
 * the change and its event, and notifies the other side (bell + email, sent after commit).
 *
 * Kg left is computed under a row lock on the trip (lockTrip), so two buyers cannot take the same last kg.
 */
import { and, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { buyerCancel, holdsKg, kgLeft, oneTapNext, paymentIsDue, round2, STATUS_LABEL, type OrderStatus } from '@/lib/domain/orders';
import { findCategory } from '@/lib/domain/categories';
import { formatMoney } from '@/components/listing/format';
import type { Ctx } from '../action';
import { lockTrip, orderFor, requireParty } from '../access';
import { currentPaymentDetails } from '../auth/provider';
import type { DbOrTx } from '../db/client';
import { items, messages, orderEvents, orders, trips, users } from '../db/schema';
import { UserError } from '../errors';
import { id, imageDataUrl, kg, money, optStr, phone, str } from '../input';
import { saveMedia } from '../media';
import { notifyUser } from '../notify';
import { getSetting } from '../settings';

// ── Inputs ──────────────────────────────────────────────────────────────────────────────────────

const recipient = { recipientName: str(80), recipientPhone: phone, recipientAddress: str(500) };

export const bagasiRequestInput = z.object({
  kind: z.literal('bagasi'),
  tripId: id,
  declaredKg: kg,
  contents: z.array(z.string().max(40)).min(1, 'Pilih isi titipan.').max(20),
  note: optStr(1000),
  ...recipient,
});
export const barangRequestInput = z.object({
  kind: z.literal('barang'),
  tripId: id,
  itemId: id,
  quantity: z.number().int().min(1).max(1000),
  note: optStr(1000),
  ...recipient,
});
export const requestInput = z.discriminatedUnion('kind', [bagasiRequestInput, barangRequestInput]);
export type RequestInput = z.input<typeof requestInput>;

const today = () => new Date().toISOString().slice(0, 10);
const link = (orderId: string) => `/orders/${orderId}`;

async function event(db: DbOrTx, orderId: string, actorId: string | null, type: string, data?: Record<string, unknown>) {
  await db.insert(orderEvents).values({ orderId, actorId, type, data });
}

/** Rows of a trip that count for kg left. Expired holds are ignored even before the sweep marks them. */
async function tripLoad(db: DbOrTx, tripId: string) {
  return db
    .select({ status: orders.status, holdExpiresAt: orders.holdExpiresAt, declaredKg: orders.declaredKg, actualKg: orders.actualKg })
    .from(orders)
    .where(eq(orders.tripId, tripId));
}

export async function kgLeftForTrip(db: DbOrTx, trip: { id: string; totalKg: number | null }) {
  return kgLeft(trip.totalKg ?? 0, await tripLoad(db, trip.id), new Date());
}

/** Units of an item already taken by accepted orders. A Barang request is a request, not a reservation (4.4). */
export async function itemTaken(db: DbOrTx, itemId: string) {
  const [r] = await db
    .select({ n: sql<number>`coalesce(sum(${orders.quantity}), 0)::int` })
    .from(orders)
    .where(and(eq(orders.itemId, itemId), inArray(orders.status, ['accepted', 'bought', 'shipped', 'delivered'])));
  return r.n;
}

// ── Buyer: request ──────────────────────────────────────────────────────────────────────────────

export async function createRequest(ctx: Ctx, input: z.output<typeof requestInput>) {
  const trip = await lockTrip(ctx.db, input.tripId);
  if (trip.ownerId === ctx.user.id) throw new UserError('Ini trip Anda sendiri.');
  if (trip.status !== 'open' || trip.kind !== input.kind) throw new UserError('Trip ini tidak menerima request.');
  if (trip.deadline < today()) throw new UserError('Batas request trip ini sudah lewat.');
  await expireStale(ctx.db, trip.id, ctx.afterCommit);

  // New-account limit (4.11): a buyer with no delivered order may have only a few pending requests.
  const [{ delivered }] = await ctx.db
    .select({ delivered: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(eq(orders.buyerId, ctx.user.id), eq(orders.status, 'delivered')));
  if (!delivered) {
    const max = await getSetting(ctx.db, 'newBuyerMaxPending');
    const [{ pending }] = await ctx.db
      .select({ pending: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.buyerId, ctx.user.id), eq(orders.status, 'requested')));
    if (pending >= max) throw new UserError(`Akun baru bisa punya paling banyak ${max} request yang menunggu jawaban.`, 'new_buyer_limit');
  }

  const holdHours = await getSetting(ctx.db, 'holdHours');
  const base = {
    tripId: trip.id,
    buyerId: ctx.user.id,
    kind: trip.kind,
    note: input.note,
    recipientName: input.recipientName,
    recipientPhone: input.recipientPhone,
    recipientAddress: input.recipientAddress,
    holdExpiresAt: new Date(Date.now() + holdHours * 3_600_000),
    currency: trip.currency,
    agreedDeadline: trip.deadline,
  };

  let values: typeof orders.$inferInsert;
  if (input.kind === 'bagasi') {
    // Accepted items (2.3): the form blocks other categories; the server refuses them too, saying which.
    const cats = await getSetting(ctx.db, 'categories');
    const refused = input.contents.filter((c) => !trip.acceptedCategories.includes(c));
    if (refused.length) {
      const names = refused.map((c) => findCategory(cats, c)?.label ?? c).join(', ');
      throw new UserError(`Penyedia tidak menerima: ${names}.`, 'category_not_accepted');
    }
    const { left } = await kgLeftForTrip(ctx.db, trip);
    if (input.declaredKg > left) throw new UserError(`Sisa bagasi hanya ${left} kg.`, 'over_capacity');
    values = { ...base, declaredKg: input.declaredKg, contents: [...new Set(input.contents)], pricePerKg: trip.pricePerKg, amountDue: round2(input.declaredKg * (trip.pricePerKg ?? 0)) };
  } else {
    const [item] = await ctx.db.select().from(items).where(and(eq(items.id, input.itemId), eq(items.tripId, trip.id), isNull(items.removedAt)));
    if (!item) throw new UserError('Barang tidak ditemukan di trip ini.');
    if (item.quantity != null) {
      const left = item.quantity - (await itemTaken(ctx.db, item.id));
      if (input.quantity > left) throw new UserError(left > 0 ? `Tersisa ${left} untuk barang ini.` : 'Barang ini sudah habis.', 'over_quantity');
    }
    const itemPrice = round2(item.price * input.quantity);
    values = { ...base, itemId: item.id, quantity: input.quantity, itemPrice, amountDue: itemPrice };
  }

  const [o] = await ctx.db.insert(orders).values(values).returning({ id: orders.id });
  await event(ctx.db, o.id, ctx.user.id, 'requested');
  await ctx.notify(trip.ownerId, { title: 'Request baru', body: `${ctx.user.name} mengirim request untuk "${trip.title}".`, link: link(o.id), email: true });
  await ctx.track('request_created', trip.id);
  return { orderId: o.id };
}

// ── Holds ───────────────────────────────────────────────────────────────────────────────────────

/**
 * Marks requests whose hold ran out as expired and tells the buyer (3.1, 4.8). Runs on a timer in the server
 * (src/backend/jobs.ts) and before any action that counts kg, so correctness never waits for the timer.
 */
export async function expireStale(db: DbOrTx, tripId: string | undefined, afterCommit: (fn: () => Promise<void>) => void) {
  const where = and(eq(orders.status, 'requested'), lt(orders.holdExpiresAt, new Date()), tripId ? eq(orders.tripId, tripId) : undefined);
  const expired = await db
    .update(orders)
    .set({ status: 'expired', closedAt: new Date(), updatedAt: new Date() })
    .where(where)
    .returning({ id: orders.id, buyerId: orders.buyerId, tripId: orders.tripId });
  for (const o of expired) {
    await event(db, o.id, null, 'expired');
    await notifyUser(db, o.buyerId, { title: 'Request kedaluwarsa', body: 'Penyedia belum menjawab, jadi kg yang ditahan dilepas.', link: link(o.id), email: true }, afterCommit);
  }
  return expired.length;
}

// ── Provider: answer ────────────────────────────────────────────────────────────────────────────

export const acceptInput = z.object({ orderId: id, itemPrice: money.optional(), fee: money.optional() });

export async function accept(ctx: Ctx, input: z.output<typeof acceptInput>) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, input.orderId, { lock: true });
  requireParty(party, 'provider');
  if (order.status !== 'requested') throw new UserError('Request ini sudah dijawab.');
  if (trip.removedAt) throw new UserError('Listing ini dihapus admin, jadi request baru tidak bisa diterima.');
  if (!holdsKg(order.status, order.holdExpiresAt, new Date())) {
    await expireStale(ctx.db, trip.id, ctx.afterCommit);
    throw new UserError('Request ini sudah kedaluwarsa.', 'expired');
  }
  if (order.kind === 'barang' && order.itemId) {
    const [item] = await ctx.db.select().from(items).where(eq(items.id, order.itemId));
    if (item?.quantity != null && (await itemTaken(ctx.db, item.id)) + (order.quantity ?? 0) > item.quantity)
      throw new UserError('Stok barang tidak cukup untuk request ini.');
  }
  const pd = await currentPaymentDetails(ctx.db, ctx.user.id);
  const itemPrice = order.kind === 'barang' ? (input.itemPrice ?? order.itemPrice ?? 0) : null;
  const fee = input.fee ?? (order.kind === 'barang' ? 0 : null);
  const amountDue = order.kind === 'barang' ? round2((itemPrice ?? 0) + (fee ?? 0)) : order.amountDue;
  await ctx.db
    .update(orders)
    .set({ status: 'accepted', acceptedAt: new Date(), holdExpiresAt: null, itemPrice, fee, amountDue, paymentDetailId: pd?.id ?? null, updatedAt: new Date() })
    .where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, 'accepted', { itemPrice, fee, amountDue });
  await ctx.notify(order.buyerId, { title: 'Request diterima', body: `Request Anda untuk "${trip.title}" diterima.`, link: link(order.id), email: true });
  await ctx.track('request_accepted', trip.id);
}

export async function decline(ctx: Ctx, orderId: string, reason: string | null) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'provider');
  if (order.status !== 'requested') throw new UserError('Request ini sudah dijawab.');
  await ctx.db.update(orders).set({ status: 'declined', closedAt: new Date(), holdExpiresAt: null, updatedAt: new Date() }).where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, 'declined', reason ? { reason } : undefined);
  await ctx.notify(order.buyerId, { title: 'Request ditolak', body: `Request untuk "${trip.title}" ditolak.${reason ? ` Alasan: ${reason}` : ''}`, link: link(order.id), email: true });
}

// ── Cancel (4.8) ────────────────────────────────────────────────────────────────────────────────

/** The buyer cancels: free until the deadline; after it, the provider is asked to approve (rule: `buyerCancel`). */
export async function cancel(ctx: Ctx, orderId: string) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'buyer');
  const [owner] = await ctx.db.select({ blockedAt: users.blockedAt }).from(users).where(eq(users.id, trip.ownerId));
  const how = buyerCancel({ status: order.status, agreedDeadline: order.agreedDeadline, tripDeadline: trip.deadline, providerBlocked: !!owner?.blockedAt }, today());
  if (how === 'free') {
    await closeAsCancelled(ctx, order.id, 'cancelled');
    await ctx.notify(trip.ownerId, { title: 'Order dibatalkan', body: `${ctx.user.name} membatalkan order di "${trip.title}".`, link: link(order.id), email: true });
    return { cancelled: true };
  }
  if (!how) throw new UserError('Order ini tidak bisa dibatalkan lagi.');
  if (order.cancelRequestedAt) throw new UserError('Permintaan batal sudah dikirim.');
  await ctx.db.update(orders).set({ cancelRequestedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, 'cancel_requested');
  await ctx.notify(trip.ownerId, { title: 'Klien minta batal', body: `Batas sudah lewat, jadi pembatalan perlu persetujuan Anda.`, link: link(order.id), email: true });
  return { cancelled: false };
}

/** The provider approves (or refuses) a late cancellation. */
export async function answerCancel(ctx: Ctx, orderId: string, approve: boolean) {
  const { order, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'provider');
  if (!order.cancelRequestedAt || !['requested', 'accepted'].includes(order.status)) throw new UserError('Tidak ada permintaan batal.');
  if (approve) await closeAsCancelled(ctx, order.id, 'cancel_approved');
  else {
    await ctx.db.update(orders).set({ cancelRequestedAt: null, updatedAt: new Date() }).where(eq(orders.id, order.id));
    await event(ctx.db, order.id, ctx.user.id, 'cancel_refused');
  }
  await ctx.notify(order.buyerId, { title: approve ? 'Pembatalan disetujui' : 'Pembatalan ditolak', link: link(order.id), email: true });
}

async function closeAsCancelled(ctx: Ctx, orderId: string, type: string) {
  await ctx.db.update(orders).set({ status: 'cancelled', closedAt: new Date(), holdExpiresAt: null, cancelRequestedAt: null, updatedAt: new Date() }).where(eq(orders.id, orderId));
  await event(ctx.db, orderId, ctx.user.id, type);
}

// ── Provider: work the order ────────────────────────────────────────────────────────────────────

async function setStatus(ctx: Ctx, order: typeof orders.$inferSelect, trip: typeof trips.$inferSelect, to: OrderStatus, data?: Record<string, unknown>) {
  const byBuyer = ctx.user.id === order.buyerId;
  const now = new Date();
  await ctx.db
    .update(orders)
    .set({
      status: to,
      updatedAt: now,
      ...(to === 'shipped' ? { shippedAt: now } : {}),
      ...(to === 'delivered' ? { deliveredAt: now, closedAt: now } : {}),
    })
    .where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, to, data);
  if (byBuyer) {
    // The buyer confirmed arrival themselves: tell the provider instead.
    await ctx.notify(trip.ownerId, { title: 'Klien konfirmasi sampai', body: `${ctx.user.name} menandai "${trip.title}" sudah sampai.`, link: link(order.id), email: true });
    if (to === 'delivered') await ctx.track('order_delivered', trip.id);
    return;
  }
  const due = paymentIsDue(order.kind, trip.paymentDue, to) && order.paymentStatus === 'unpaid';
  await ctx.notify(order.buyerId, {
    title: `Order ${STATUS_LABEL[to].toLowerCase()}`,
    body: `"${trip.title}": ${STATUS_LABEL[to]}.${due ? ' Pembayaran sudah jatuh tempo.' : ''}`,
    link: link(order.id),
    email: true,
  });
  if (to === 'delivered') await ctx.track('order_delivered', trip.id);
}

/** One tap to the next step (order sheet, 3.3): dropped off, shipped, delivered. */
export async function advance(ctx: Ctx, orderId: string) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'provider');
  const next = oneTapNext(order.kind, order.status);
  if (!next) throw new UserError('Langkah ini perlu diisi dulu (timbang atau bukti beli).');
  await setStatus(ctx, order, trip, next);
}

/** The buyer confirms the parcel arrived (only once it is shipped). Same end state as the provider's tap. */
export async function confirmReceived(ctx: Ctx, orderId: string) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'buyer');
  if (order.status === 'delivered') return;
  if (order.status !== 'shipped') throw new UserError('Order ini belum dikirim, jadi belum bisa dikonfirmasi sampai.');
  await setStatus(ctx, order, trip, 'delivered', { by: 'buyer' });
}

/** Ships every ready order of a trip in one tap and tells each buyer (flows: "one tap tells every buyer"). */
export async function shipAll(ctx: Ctx, tripId: string, trackingNumber: string | null) {
  const trip = await lockTrip(ctx.db, tripId, { allowRemoved: true });
  if (trip.ownerId !== ctx.user.id) throw new UserError('Tidak ditemukan.');
  const ready = trip.kind === 'bagasi' ? 'weighed' : 'bought';
  const list = await ctx.db.select().from(orders).where(and(eq(orders.tripId, trip.id), eq(orders.status, ready))).for('update');
  for (const o of list) {
    if (trackingNumber && !o.trackingNumber) await ctx.db.update(orders).set({ trackingNumber }).where(eq(orders.id, o.id));
    await setStatus(ctx, o, trip, 'shipped');
  }
  return { shipped: list.length };
}

export const handoverInput = z.object({ orderId: id, actualKg: z.number().finite().min(0).max(1000), photo: imageDataUrl.nullable().optional() });

/**
 * Bagasi handover (3.4): the weighed kg and an optional photo. Moves the order to Weighed and sets the amount due
 * from the actual weight and the price agreed at the request. It can be corrected until shipping; every change is logged with the old and new value.
 */
export async function recordHandover(ctx: Ctx, input: z.output<typeof handoverInput>) {
  const { order, party } = await orderFor(ctx.db, ctx.user, input.orderId, { lock: true });
  requireParty(party, 'provider');
  if (order.kind !== 'bagasi') throw new UserError('Hanya untuk Jastip Bagasi.');
  if (!['accepted', 'dropped_off', 'weighed'].includes(order.status)) throw new UserError('Order ini tidak bisa ditimbang sekarang.');
  const photoId = input.photo ? await saveMedia(ctx.db, ctx.user.id, 'handover', input.photo, order.id) : order.handoverPhotoId;
  const amountDue = round2(input.actualKg * (order.pricePerKg ?? 0));
  const correction = order.status === 'weighed';
  await ctx.db
    .update(orders)
    .set({ status: 'weighed', actualKg: input.actualKg, handoverPhotoId: photoId, handoverAt: order.handoverAt ?? new Date(), amountDue, updatedAt: new Date() })
    .where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, correction ? 'weight_corrected' : 'weighed', {
    declaredKg: order.declaredKg,
    actualKg: input.actualKg,
    previousKg: order.actualKg,
    difference: round2(input.actualKg - (order.declaredKg ?? 0)),
    amountDue,
  });
  await ctx.notify(order.buyerId, {
    title: correction ? 'Berat dikoreksi' : 'Titipan ditimbang',
    body: `Berat aktual ${input.actualKg} kg (diperkirakan ${order.declaredKg} kg).`,
    link: link(order.id),
    email: true,
  });
}

export const boughtInput = z.object({ orderId: id, itemPhoto: imageDataUrl, receiptPhoto: imageDataUrl, itemPrice: money.optional() });

/** Barang: the provider bought the item and shows the item and the receipt as proof (flow step 4). */
export async function markBought(ctx: Ctx, input: z.output<typeof boughtInput>) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, input.orderId, { lock: true });
  requireParty(party, 'provider');
  if (order.kind !== 'barang' || order.status !== 'accepted') throw new UserError('Order ini tidak bisa ditandai dibeli sekarang.');
  const purchasePhotoId = await saveMedia(ctx.db, ctx.user.id, 'purchase', input.itemPhoto, order.id);
  const receiptPhotoId = await saveMedia(ctx.db, ctx.user.id, 'receipt', input.receiptPhoto, order.id);
  const itemPrice = input.itemPrice ?? order.itemPrice ?? 0;
  const amountDue = round2(itemPrice + (order.fee ?? 0));
  await ctx.db.update(orders).set({ purchasePhotoId, receiptPhotoId, boughtAt: new Date(), itemPrice, amountDue }).where(eq(orders.id, order.id));
  await setStatus(ctx, { ...order, itemPrice, amountDue }, trip, 'bought', { itemPrice, amountDue });
}

export const sheetRowInput = z.object({ orderId: id, trackingNumber: optStr(100), providerNotes: optStr(1000) });

/** Tracking number and notes, edited in the order sheet row (3.3). */
export async function updateSheetRow(ctx: Ctx, input: z.output<typeof sheetRowInput>) {
  const { order, party } = await orderFor(ctx.db, ctx.user, input.orderId, { lock: true });
  requireParty(party, 'provider');
  await ctx.db.update(orders).set({ trackingNumber: input.trackingNumber, providerNotes: input.providerNotes, updatedAt: new Date() }).where(eq(orders.id, order.id));
  if (input.trackingNumber !== order.trackingNumber) {
    await event(ctx.db, order.id, ctx.user.id, 'tracking', { trackingNumber: input.trackingNumber });
    if (input.trackingNumber) await ctx.notify(order.buyerId, { title: 'Nomor resi tersedia', body: `Resi: ${input.trackingNumber}`, link: link(order.id), email: true });
  }
}

// ── Money, recorded only (4.1) ──────────────────────────────────────────────────────────────────

/** The provider sets the amount due by hand; the buyer is told the old and the new amount. */
export async function setAmountDue(ctx: Ctx, orderId: string, amount: number) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'provider');
  if (['declined', 'cancelled', 'expired'].includes(order.status)) throw new UserError('Order ini sudah ditutup.');
  await ctx.db.update(orders).set({ amountDue: amount, updatedAt: new Date() }).where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, 'amount_due', { from: order.amountDue, to: amount });
  if (amount !== order.amountDue)
    await ctx.notify(order.buyerId, {
      title: 'Tagihan berubah',
      body: `Tagihan untuk "${trip.title}" sekarang ${formatMoney(amount, order.currency)}, sebelumnya ${formatMoney(order.amountDue, order.currency)}.`,
      link: link(order.id),
      email: true,
    });
}

export const proofInput = z.object({ orderId: id, image: imageDataUrl.nullable().optional(), note: optStr(500) }).refine((p) => p.image || p.note, 'Unggah bukti atau tulis catatan.');

/** The buyer uploads proof of transfer, or writes a note. The provider still checks their bank before marking paid. */
export async function submitPaymentProof(ctx: Ctx, input: z.output<typeof proofInput>) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, input.orderId, { lock: true });
  requireParty(party, 'buyer');
  if (['requested', 'declined', 'cancelled', 'expired'].includes(order.status)) throw new UserError('Order ini belum bisa dibayar.');
  const proofId = input.image ? await saveMedia(ctx.db, ctx.user.id, 'payment_proof', input.image, order.id) : order.paymentProofId;
  await ctx.db.update(orders).set({ paymentProofId: proofId, paymentNote: input.note ?? order.paymentNote, updatedAt: new Date() }).where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, 'payment_proof');
  await ctx.notify(trip.ownerId, { title: 'Bukti bayar dikirim', body: 'Cek rekening Anda sebelum menandai lunas.', link: link(order.id), email: true });
}

export async function setPaid(ctx: Ctx, orderId: string, paid: boolean) {
  const { order, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'provider');
  if (['requested', 'declined', 'cancelled', 'expired'].includes(order.status)) throw new UserError('Order ini belum bisa ditandai lunas.');
  await ctx.db.update(orders).set({ paymentStatus: paid ? 'paid' : 'unpaid', paidAt: paid ? new Date() : null, updatedAt: new Date() }).where(eq(orders.id, order.id));
  await event(ctx.db, order.id, ctx.user.id, paid ? 'paid' : 'unpaid');
  if (paid) await ctx.notify(order.buyerId, { title: 'Pembayaran diterima', link: link(order.id), email: true });
}

// ── Ratings (4.5) ───────────────────────────────────────────────────────────────────────────────

export async function rateProvider(ctx: Ctx, orderId: string, stars: number) {
  const { order, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'buyer');
  if (order.status !== 'delivered') throw new UserError('Rating bisa diberikan setelah order sampai.');
  if (order.rating != null) throw new UserError('Order ini sudah diberi rating.');
  await ctx.db.update(orders).set({ rating: stars, ratedAt: new Date() }).where(eq(orders.id, order.id));
}

export async function rateBuyer(ctx: Ctx, orderId: string, stars: number) {
  const { order, party } = await orderFor(ctx.db, ctx.user, orderId, { lock: true });
  requireParty(party, 'provider');
  if (order.status !== 'delivered') throw new UserError('Rating bisa diberikan setelah order sampai.');
  if (order.buyerRating != null) throw new UserError('Order ini sudah diberi rating.');
  await ctx.db.update(orders).set({ buyerRating: stars, buyerRatedAt: new Date() }).where(eq(orders.id, order.id));
}

// ── Request chat (1.1) ──────────────────────────────────────────────────────────────────────────

export async function sendMessage(ctx: Ctx, orderId: string, body: string) {
  const { order, trip, party } = await orderFor(ctx.db, ctx.user, orderId);
  requireParty(party, 'buyer', 'provider');
  await ctx.db.insert(messages).values({ orderId: order.id, senderId: ctx.user.id, body });
  const other = party === 'buyer' ? trip.ownerId : order.buyerId;
  await ctx.notify(other, { title: `Pesan dari ${ctx.user.name}`, body: body.slice(0, 140), link: link(order.id) });
}

/** Provider ratings that count: delivered orders only (4.5). */
export async function providerRating(db: DbOrTx, providerId: string) {
  const [r] = await db
    .select({ avg: sql<number | null>`avg(${orders.rating})::float`, n: sql<number>`count(${orders.rating})::int`, done: sql<number>`count(*) filter (where ${orders.status} = 'delivered')::int` })
    .from(orders)
    .innerJoin(trips, eq(trips.id, orders.tripId))
    .where(and(eq(trips.ownerId, providerId), eq(orders.status, 'delivered')));
  return { average: r.avg == null ? null : Math.round(r.avg * 10) / 10, count: r.n, completed: r.done };
}


/**
 * What leaves the server. Every page reads through these projections, never raw rows (backlog 1.4, 1.7):
 * - public views (trip page, provider profile, search) carry no phone, email, address or bank details;
 * - an order is shown only to its buyer and its provider; the provider's bank details reach the buyer only on
 *   that buyer's accepted order; the buyer's phone reaches the provider (WhatsApp button, 3.3).
 */
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { buyerCancel, kgLeft } from '@/lib/domain/orders';
import { activePurchase, featuredUntil } from '@/lib/domain/plans';
import type { SessionUser } from './auth/session';
import type { DbOrTx } from './db/client';
import { items, messages, orderEvents, orders, paymentDetails, purchases, trips, users } from './db/schema';
import { mediaUrl } from './media';
import { orderFor } from './access';
import { getSetting } from './settings';

export type ProviderCard = Awaited<ReturnType<typeof providerCard>>;

/** A provider as anyone may see them. */
export async function providerCard(db: DbOrTx, userId: string) {
  const [u] = await db
    .select({ id: users.id, name: users.name, city: users.city, bio: users.bio, avatarId: users.avatarId, phoneVerifiedAt: users.phoneVerifiedAt, createdAt: users.createdAt, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.id, userId));
  if (!u || u.deletedAt) return null;
  const [r] = await db
    .select({ avg: sql<number | null>`avg(${orders.rating})::float`, n: sql<number>`count(${orders.rating})::int`, done: sql<number>`count(*)::int` })
    .from(orders)
    .innerJoin(trips, eq(trips.id, orders.tripId))
    .where(and(eq(trips.ownerId, userId), eq(orders.status, 'delivered')));
  const newBelow = await getSetting(db, 'newProviderBelow');
  const paid = await getSetting(db, 'paidPlansEnabled');
  const plans = paid ? await db.select().from(purchases).where(eq(purchases.userId, userId)) : [];
  return {
    id: u.id,
    name: u.name,
    city: u.city,
    bio: u.bio,
    avatarUrl: mediaUrl(u.avatarId),
    phoneVerified: !!u.phoneVerifiedAt,
    memberSince: u.createdAt,
    rating: r.avg == null ? null : Math.round(r.avg * 10) / 10,
    ratingCount: r.n,
    completedOrders: r.done,
    isNew: r.done < newBelow,
    pro: !!activePurchase(plans, userId, 'pro'),
    promoted: !!activePurchase(plans, userId, 'promoted'),
  };
}

type TripRow = typeof trips.$inferSelect;

/** A trip as anyone may see it, with live kg left (3.1) and, for Barang, its items. */
export async function publicTrip(db: DbOrTx, trip: TripRow) {
  const now = new Date();
  const load = await db
    .select({ status: orders.status, holdExpiresAt: orders.holdExpiresAt, declaredKg: orders.declaredKg, actualKg: orders.actualKg })
    .from(orders)
    .where(eq(orders.tripId, trip.id));
  const kg = trip.kind === 'bagasi' ? kgLeft(trip.totalKg ?? 0, load, now) : null;
  const itemRows =
    trip.kind === 'barang'
      ? await db.select().from(items).where(and(eq(items.tripId, trip.id), isNull(items.removedAt))).orderBy(desc(items.createdAt))
      : [];
  const taken = itemRows.length
    ? await db
        .select({ itemId: orders.itemId, n: sql<number>`coalesce(sum(${orders.quantity}), 0)::int` })
        .from(orders)
        .where(and(inArray(orders.itemId, itemRows.map((i) => i.id)), inArray(orders.status, ['accepted', 'bought', 'shipped', 'delivered'])))
        .groupBy(orders.itemId)
    : [];
  const paid = await getSetting(db, 'paidPlansEnabled');
  const boosts = paid ? await db.select().from(purchases).where(and(eq(purchases.kind, 'boost'), eq(purchases.tripId, trip.id))) : [];
  return {
    id: trip.id,
    code: trip.code,
    kind: trip.kind,
    status: trip.status,
    title: trip.title,
    origin: { city: trip.originCity, country: trip.originCountry },
    destination: { city: trip.destinationCity, country: trip.destinationCountry },
    departureDate: trip.departureDate,
    arrivalDate: trip.arrivalDate,
    deadline: trip.deadline,
    currency: trip.currency,
    totalKg: trip.totalKg,
    pricePerKg: trip.pricePerKg,
    kg,
    acceptedCategories: trip.acceptedCategories,
    paymentDue: trip.paymentDue,
    notes: trip.notes,
    coverUrl: mediaUrl(trip.coverImageId),
    ticketVerified: trip.ticketStatus === 'approved',
    featuredUntil: featuredUntil(boosts, trip.id) ?? null,
    viewCount: trip.viewCount,
    ownerId: trip.ownerId,
    items: itemRows.map((i) => {
      const used = taken.find((t) => t.itemId === i.id)?.n ?? 0;
      return {
        id: i.id,
        title: i.title,
        price: i.price,
        quantity: i.quantity,
        sold: used,
        left: i.quantity == null ? null : Math.max(0, i.quantity - used),
        category: i.category,
        subcategory: i.subcategory,
        boughtIn: i.boughtIn,
        imageUrl: mediaUrl(i.imageId),
        videoUrl: mediaUrl(i.videoId),
        createdAt: i.createdAt,
      };
    }),
  };
}
export type PublicTrip = Awaited<ReturnType<typeof publicTrip>>;

/** A provider's public profile: the card and their open, listed trips (no drafts, no removed trips). */
export async function providerProfile(db: DbOrTx, userId: string) {
  const provider = await providerCard(db, userId);
  if (!provider) return null;
  const rows = await db
    .select()
    .from(trips)
    .where(and(eq(trips.ownerId, userId), eq(trips.status, 'open'), isNull(trips.removedAt)))
    .orderBy(asc(trips.departureDate));
  return { provider, trips: await Promise.all(rows.map((t) => publicTrip(db, t))) };
}

/** One order for its buyer or provider (or the admin, reading a report). */
export async function orderView(db: DbOrTx, user: SessionUser, orderId: string) {
  const { order, trip, party } = await orderFor(db, user, orderId, { allowAdmin: true });
  const [buyer] = await db.select({ id: users.id, name: users.name, city: users.city, phone: users.phone }).from(users).where(eq(users.id, order.buyerId));
  const [owner] = await db.select({ blockedAt: users.blockedAt }).from(users).where(eq(users.id, trip.ownerId));
  const providerBlocked = !!owner?.blockedAt;
  const today = new Date().toISOString().slice(0, 10);
  const [item] = order.itemId ? await db.select().from(items).where(eq(items.id, order.itemId)) : [];
  const accepted = !['requested', 'declined', 'cancelled', 'expired'].includes(order.status);
  // Bank details: the provider sees their own; the buyer only once the request is accepted (1.4).
  const [pd] =
    order.paymentDetailId && (party !== 'buyer' || accepted)
      ? await db
          .select({ bankName: paymentDetails.bankName, accountName: paymentDetails.accountName, accountNumber: paymentDetails.accountNumber })
          .from(paymentDetails)
          .where(eq(paymentDetails.id, order.paymentDetailId))
      : [];
  const events = await db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(asc(orderEvents.at));
  const chat = await db
    .select({ id: messages.id, senderId: messages.senderId, body: messages.body, createdAt: messages.createdAt })
    .from(messages)
    .where(eq(messages.orderId, order.id))
    .orderBy(asc(messages.createdAt));
  return {
    party,
    order: {
      ...order,
      handoverPhotoUrl: mediaUrl(order.handoverPhotoId),
      purchasePhotoUrl: mediaUrl(order.purchasePhotoId),
      receiptPhotoUrl: mediaUrl(order.receiptPhotoId),
      paymentProofUrl: mediaUrl(order.paymentProofId),
      // Provider-only working fields.
      providerNotes: party === 'buyer' ? null : order.providerNotes,
    },
    /** How the buyer may cancel now, by the rule the server applies; null for the others. */
    cancel: party === 'buyer' ? buyerCancel({ status: order.status, agreedDeadline: order.agreedDeadline, tripDeadline: trip.deadline, providerBlocked }, today) : null,
    providerBlocked,
    trip: await publicTrip(db, trip),
    provider: await providerCard(db, trip.ownerId),
    buyer: { id: buyer.id, name: buyer.name, city: buyer.city, phone: party === 'buyer' ? null : buyer.phone },
    item: item ? { id: item.id, title: item.title, price: item.price, imageUrl: mediaUrl(item.imageId) } : null,
    paymentDetails: pd ?? null,
    // Event data holds only numbers, text and null (written in orders/service.ts).
    events: events.map((e) => ({ type: e.type, at: e.at, data: e.data as Record<string, string | number | null> | null, byMe: e.actorId === user.id })),
    messages: chat.map((m) => ({ ...m, mine: m.senderId === user.id })),
  };
}
export type OrderView = Awaited<ReturnType<typeof orderView>>;

/**
 * Order server functions: thin wrappers over src/backend/orders/service.ts (the rules) and views.ts (what is shown).
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { id, optStr, str } from '../input';
import { acceptInput, boughtInput, handoverInput, proofInput, requestInput, sheetRowInput } from './service';

export const createRequestFn = createServerFn({ method: 'POST' })
  .validator(requestInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { createRequest } = await import('./service');
    return userAction({ rate: 'request' }, (ctx) => createRequest(ctx, data));
  });

export const getOrderFn = createServerFn({ method: 'GET' })
  .validator(z.object({ orderId: id }))
  .handler(async ({ data }) => {
    const { requireUser } = await import('../action');
    const { getDb } = await import('../db/client');
    const { orderView } = await import('../views');
    return orderView(getDb(), await requireUser(), data.orderId);
  });

/** The signed-in user's orders: as buyer (Klien) or on their trips (Provider inbox). */
export const myOrdersFn = createServerFn({ method: 'GET' })
  .validator(z.object({ as: z.enum(['buyer', 'provider']) }))
  .handler(async ({ data }) => {
    const { requireUser } = await import('../action');
    const { getDb } = await import('../db/client');
    const { orders, trips, users, items } = await import('../db/schema');
    const { desc, eq, sql } = await import('drizzle-orm');
    const { alias } = await import('drizzle-orm/pg-core');
    const user = await requireUser();
    const owners = alias(users, 'owners');
    return getDb()
      .select({
        id: orders.id,
        kind: orders.kind,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        declaredKg: orders.declaredKg,
        actualKg: orders.actualKg,
        quantity: orders.quantity,
        amountDue: orders.amountDue,
        currency: orders.currency,
        holdExpiresAt: orders.holdExpiresAt,
        cancelRequestedAt: orders.cancelRequestedAt,
        /** The buyer sent a proof or a payment note: the provider has something to check (dashboard). */
        hasProof: sql<boolean>`(${orders.paymentProofId} is not null or ${orders.paymentNote} is not null)`,
        trackingNumber: orders.trackingNumber,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        tripId: trips.id,
        tripCode: trips.code,
        tripTitle: trips.title,
        deadline: trips.deadline,
        paymentDue: trips.paymentDue,
        buyerName: users.name,
        providerName: owners.name,
        itemTitle: items.title,
      })
      .from(orders)
      .innerJoin(trips, eq(trips.id, orders.tripId))
      .innerJoin(owners, eq(owners.id, trips.ownerId))
      .innerJoin(users, eq(users.id, orders.buyerId))
      .leftJoin(items, eq(items.id, orders.itemId))
      .where(data.as === 'buyer' ? eq(orders.buyerId, user.id) : eq(trips.ownerId, user.id))
      .orderBy(desc(orders.updatedAt))
      .limit(500);
  });

/** The order sheet of one trip (3.3): every order, no limit, for the trip's provider only. */
export const tripSheetFn = createServerFn({ method: 'GET' })
  .validator(z.object({ tripId: id }))
  .handler(async ({ data }) => {
    const { requireUser } = await import('../action');
    const { getDb } = await import('../db/client');
    const { orders, users, items } = await import('../db/schema');
    const { asc, eq } = await import('drizzle-orm');
    const { ownTrip } = await import('../access');
    const { publicTrip } = await import('../views');
    const user = await requireUser();
    const db = getDb();
    const trip = await ownTrip(db, user, data.tripId);
    const rows = await db
      .select({
        id: orders.id,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        buyerName: users.name,
        buyerPhone: users.phone,
        declaredKg: orders.declaredKg,
        actualKg: orders.actualKg,
        pricePerKg: orders.pricePerKg,
        itemTitle: items.title,
        quantity: orders.quantity,
        amountDue: orders.amountDue,
        currency: orders.currency,
        recipientName: orders.recipientName,
        recipientPhone: orders.recipientPhone,
        recipientAddress: orders.recipientAddress,
        trackingNumber: orders.trackingNumber,
        providerNotes: orders.providerNotes,
        paymentProofId: orders.paymentProofId,
        cancelRequestedAt: orders.cancelRequestedAt,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.buyerId))
      .leftJoin(items, eq(items.id, orders.itemId))
      .where(eq(orders.tripId, trip.id))
      .orderBy(asc(orders.createdAt));
    return { trip: await publicTrip(db, trip), orders: rows };
  });

const orderOnly = z.object({ orderId: id });

export const acceptFn = createServerFn({ method: 'POST' })
  .validator(acceptInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { accept } = await import('./service');
    return userAction({ provider: true }, (ctx) => accept(ctx, data));
  });

export const declineFn = createServerFn({ method: 'POST' })
  .validator(z.object({ orderId: id, reason: optStr(300) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { decline } = await import('./service');
    return userAction({}, (ctx) => decline(ctx, data.orderId, data.reason));
  });

export const cancelFn = createServerFn({ method: 'POST' })
  .validator(orderOnly)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { cancel } = await import('./service');
    return userAction({}, (ctx) => cancel(ctx, data.orderId));
  });

export const answerCancelFn = createServerFn({ method: 'POST' })
  .validator(z.object({ orderId: id, approve: z.boolean() }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { answerCancel } = await import('./service');
    return userAction({}, (ctx) => answerCancel(ctx, data.orderId, data.approve));
  });

export const advanceFn = createServerFn({ method: 'POST' })
  .validator(orderOnly)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { advance } = await import('./service');
    return userAction({}, (ctx) => advance(ctx, data.orderId));
  });

export const confirmReceivedFn = createServerFn({ method: 'POST' })
  .validator(orderOnly)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { confirmReceived } = await import('./service');
    return userAction({}, (ctx) => confirmReceived(ctx, data.orderId));
  });

export const shipAllFn = createServerFn({ method: 'POST' })
  .validator(z.object({ tripId: id, trackingNumber: optStr(100) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { shipAll } = await import('./service');
    return userAction({}, (ctx) => shipAll(ctx, data.tripId, data.trackingNumber));
  });

export const recordHandoverFn = createServerFn({ method: 'POST' })
  .validator(handoverInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { recordHandover } = await import('./service');
    return userAction({}, (ctx) => recordHandover(ctx, data));
  });

export const markBoughtFn = createServerFn({ method: 'POST' })
  .validator(boughtInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { markBought } = await import('./service');
    return userAction({}, (ctx) => markBought(ctx, data));
  });

export const updateSheetRowFn = createServerFn({ method: 'POST' })
  .validator(sheetRowInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { updateSheetRow } = await import('./service');
    return userAction({}, (ctx) => updateSheetRow(ctx, data));
  });

export const setAmountDueFn = createServerFn({ method: 'POST' })
  .validator(z.object({ orderId: id, amount: z.number().finite().min(0).max(1_000_000_000) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { setAmountDue } = await import('./service');
    return userAction({}, (ctx) => setAmountDue(ctx, data.orderId, data.amount));
  });

export const submitPaymentProofFn = createServerFn({ method: 'POST' })
  .validator(proofInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { submitPaymentProof } = await import('./service');
    return userAction({}, (ctx) => submitPaymentProof(ctx, data));
  });

export const setPaidFn = createServerFn({ method: 'POST' })
  .validator(z.object({ orderId: id, paid: z.boolean() }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { setPaid } = await import('./service');
    return userAction({}, (ctx) => setPaid(ctx, data.orderId, data.paid));
  });

export const rateFn = createServerFn({ method: 'POST' })
  .validator(z.object({ orderId: id, stars: z.number().int().min(1).max(5), as: z.enum(['buyer', 'provider']) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { rateBuyer, rateProvider } = await import('./service');
    return userAction({}, (ctx) => (data.as === 'buyer' ? rateProvider(ctx, data.orderId, data.stars) : rateBuyer(ctx, data.orderId, data.stars)));
  });

export const sendMessageFn = createServerFn({ method: 'POST' })
  .validator(z.object({ orderId: id, body: str(2000) }))
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { sendMessage } = await import('./service');
    return userAction({ rate: 'message' }, (ctx) => sendMessage(ctx, data.orderId, data.body));
  });

/**
 * Order steps, per trip kind, as in the Day 0 flows (docs/flows):
 *
 *   Bagasi: requested → accepted → dropped_off → weighed → shipped → delivered
 *   Barang: requested → accepted → bought → shipped → delivered
 *
 * Off the main line: declined (provider), cancelled (buyer, or provider-approved after the deadline) and
 * expired (the hold ran out unanswered). Payment is tracked beside the steps (unpaid / paid), not as a step.
 * Pure and shared: the server enforces these rules; the screens only use them to show the right button.
 */
export type TripKind = 'bagasi' | 'barang';
export type OrderStatus =
  | 'requested'
  | 'accepted'
  | 'dropped_off'
  | 'weighed'
  | 'bought'
  | 'shipped'
  | 'delivered'
  | 'declined'
  | 'cancelled'
  | 'expired';
export type PaymentStatus = 'unpaid' | 'paid';

export const STEPS: Record<TripKind, readonly OrderStatus[]> = {
  bagasi: ['requested', 'accepted', 'dropped_off', 'weighed', 'shipped', 'delivered'],
  barang: ['requested', 'accepted', 'bought', 'shipped', 'delivered'],
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  requested: 'Diminta',
  accepted: 'Diterima',
  dropped_off: 'Diserahkan',
  weighed: 'Ditimbang',
  bought: 'Sudah dibeli',
  shipped: 'Dikirim',
  delivered: 'Sampai',
  declined: 'Ditolak',
  cancelled: 'Dibatalkan',
  expired: 'Kedaluwarsa',
};

export const ENDED: readonly OrderStatus[] = ['delivered', 'declined', 'cancelled', 'expired'];
/** Orders still being worked on: they block account deletion and count as "open orders". */
export const isOpen = (s: OrderStatus) => !ENDED.includes(s);

/** The step after `status` on the main line, or null at the end or off the line. */
export function nextStatus(kind: TripKind, status: OrderStatus): OrderStatus | null {
  const steps = STEPS[kind];
  const i = steps.indexOf(status);
  return i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
}

/**
 * The provider's one-tap advance (order sheet, backlog 3.3), from accepted onwards. Accepting and declining a
 * request are their own actions; weighing needs the actual kg; buying needs the purchase photos.
 */
export function oneTapNext(kind: TripKind, status: OrderStatus): OrderStatus | null {
  if (status === 'requested') return null;
  const next = nextStatus(kind, status);
  if (next === 'weighed' || next === 'bought') return null;
  return next;
}

/** True when the buyer still has their kg (Bagasi) held or taken. */
export function holdsKg(status: OrderStatus, holdExpiresAt: Date | null, now: Date): boolean {
  if (status === 'requested') return !!holdExpiresAt && holdExpiresAt > now;
  return !['declined', 'cancelled', 'expired'].includes(status);
}

/** Kg an order takes: the weighed amount once known, otherwise the declared amount. */
export const orderKg = (o: { declaredKg: number | null; actualKg: number | null }) => o.actualKg ?? o.declaredKg ?? 0;

/**
 * Kg left on a Bagasi trip = total − accepted − held by unexpired pending requests (backlog 3.1).
 * The server computes this under a row lock on the trip, so two buyers cannot take the same last kg.
 */
export function kgLeft(
  totalKg: number,
  orders: { status: OrderStatus; holdExpiresAt: Date | null; declaredKg: number | null; actualKg: number | null }[],
  now: Date,
) {
  let accepted = 0;
  let held = 0;
  for (const o of orders) {
    if (!holdsKg(o.status, o.holdExpiresAt, now)) continue;
    if (o.status === 'requested') held += orderKg(o);
    else accepted += orderKg(o);
  }
  return { accepted: round1(accepted), held: round1(held), left: Math.max(0, round1(totalKg - accepted - held)) };
}

/**
 * When payment falls due: after handover (Bagasi: dropped off/weighed; Barang: bought) or after shipping.
 * The provider picks this per trip (backlog 4.1).
 */
export function paymentIsDue(kind: TripKind, due: 'after_handover' | 'after_shipping', status: OrderStatus) {
  const steps = STEPS[kind];
  const from = due === 'after_shipping' ? 'shipped' : kind === 'bagasi' ? 'weighed' : 'bought';
  const i = steps.indexOf(status);
  return i >= 0 && i >= steps.indexOf(from);
}

/**
 * How a buyer may cancel (backlog 4.8): 'free' until the deadline, then 'ask' (the provider must approve), null once
 * the goods are handed over or bought. The deadline is the later of the one agreed at the request and the trip's own.
 * A blocked provider cannot answer or finish an order, so then the buyer may always end it.
 */
export function buyerCancel(
  o: { status: OrderStatus; agreedDeadline: string; tripDeadline: string; providerBlocked: boolean },
  today: string,
): 'free' | 'ask' | null {
  if (o.providerBlocked && isOpen(o.status)) return 'free';
  if (o.status !== 'requested' && o.status !== 'accepted') return null;
  return today <= o.agreedDeadline || today <= o.tripDeadline ? 'free' : 'ask';
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;

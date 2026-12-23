/**
 * The whole database. Words follow GLOSSARY.md: a Trip is what a provider publishes (Bagasi: kg of luggage;
 * Barang: a page of Items), an Order is a buyer's request on a Trip from the moment it is sent.
 *
 * Rules that the schema itself enforces (secure by design, docs/adr/0001):
 * - one account per verified phone (partial unique index), one per email;
 * - an order's kg and money are non-negative; a rating is 1 to 5;
 * - a Trip's deadline is not after its departure.
 * Who may read or change a row is enforced in src/backend (guards), never in the browser.
 */
import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const created = () => ts('created_at').notNull().defaultNow();
const money = (name: string) => numeric(name, { precision: 18, scale: 2, mode: 'number' });
const kg = (name: string) => numeric(name, { precision: 8, scale: 2, mode: 'number' });

export const roleEnum = pgEnum('role', ['member', 'admin']);
export const tripKindEnum = pgEnum('trip_kind', ['bagasi', 'barang']);
export const tripStatusEnum = pgEnum('trip_status', ['draft', 'open', 'closed', 'completed']);
export const currencyEnum = pgEnum('currency', ['IDR', 'SAR', 'AUD']);
export const countryEnum = pgEnum('country', ['SA', 'ID', 'AU']);
export const paymentDueEnum = pgEnum('payment_due', ['after_handover', 'after_shipping']);
export const orderStatusEnum = pgEnum('order_status', [
  'requested',
  'accepted',
  'dropped_off',
  'weighed',
  'bought',
  'shipped',
  'delivered',
  'declined',
  'cancelled',
  'expired',
]);
export const paymentStatusEnum = pgEnum('payment_status', ['unpaid', 'paid']);
export const channelEnum = pgEnum('channel', ['email', 'phone']);
export const reportTargetEnum = pgEnum('report_target', ['trip', 'user', 'order']);
export const reportStatusEnum = pgEnum('report_status', ['open', 'resolved']);
export const mediaKindEnum = pgEnum('media_kind', [
  'trip',
  'item',
  'item_video',
  'handover',
  'receipt',
  'purchase',
  'payment_proof',
  'ticket',
]);
export const modeEnum = pgEnum('mode', ['client', 'provider']);
export const ticketStatusEnum = pgEnum('ticket_status', ['none', 'pending', 'approved', 'rejected']);
export const planKindEnum = pgEnum('plan_kind', ['boost', 'nff_single', 'nff_block', 'pro', 'promoted']);

// ── People ──────────────────────────────────────────────────────────────────────────────────────

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Lower-cased. Null after account deletion. */
    email: text('email'),
    emailVerifiedAt: ts('email_verified_at'),
    /** E.164 (+62…, +966…). The buyer's contact number until verified; one account per verified number. */
    phone: text('phone'),
    phoneVerifiedAt: ts('phone_verified_at'),
    name: text('name').notNull(),
    city: text('city'),
    role: roleEnum('role').notNull().default('member'),
    /** Version of the terms text accepted (texts.version of key 'terms'), and when. Backlog 1.3. */
    termsVersion: integer('terms_version'),
    termsAcceptedAt: ts('terms_accepted_at'),
    blockedAt: ts('blocked_at'),
    blockedReason: text('blocked_reason'),
    deletedAt: ts('deleted_at'),
    /** Which side of the app the account is using: Klien or Provider (header switch). */
    mode: modeEnum('mode').notNull().default('client'),
    bio: text('bio'),
    avatarId: uuid('avatar_id'),
    /** Seeded demo account (test site only). */
    demo: boolean('demo').notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex('users_email_key').on(t.email),
    uniqueIndex('users_verified_phone_key').on(t.phone).where(sql`${t.phoneVerifiedAt} is not null`),
  ],
);

/**
 * A provider's bank details, one row per change (backlog 1.4, 4.10). The row in force for new orders is the latest
 * whose effective_at has passed; an order keeps the row it was accepted with.
 */
export const paymentDetails = pgTable(
  'payment_details',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    bankName: text('bank_name').notNull(),
    accountName: text('account_name').notNull(),
    accountNumber: text('account_number').notNull(),
    effectiveAt: ts('effective_at').notNull(),
    createdAt: created(),
  },
  (t) => [index('payment_details_user_idx').on(t.userId, t.effectiveAt)],
);

/** Only the SHA-256 of the cookie token is stored, so a database leak cannot be replayed. */
export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: ts('expires_at').notNull(),
    createdAt: created(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

/**
 * A magic link (purpose 'login'), a phone code (purpose 'verify_phone') or a link that confirms a new
 * contact email (purpose 'change_email', target = the new address). Hashed, single use, short-lived.
 * `signup` holds what a new user typed before the link was sent (name, phone, terms); `draft` holds the request
 * they were writing, so the link brings them back to it on any device (backlog 1.5).
 */
export const loginTokens = pgTable(
  'login_tokens',
  {
    id: text('id').primaryKey(),
    purpose: text('purpose', { enum: ['login', 'verify_phone', 'change_email'] }).notNull(),
    channel: channelEnum('channel').notNull(),
    target: text('target').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    signup: jsonb('signup').$type<{ name: string; phone?: string; termsVersion: number }>(),
    next: text('next'),
    draft: jsonb('draft'),
    /** SHA-256 of the 6-digit phone code (purpose 'verify_phone'). */
    codeHash: text('code_hash'),
    attempts: smallint('attempts').notNull().default(0),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    createdAt: created(),
  },
  (t) => [index('login_tokens_target_idx').on(t.target)],
);

/** Fixed-window counters for rate limits (backlog 1.7, 4.11). Keys: `<action>:ip:<ip>`, `<action>:user:<id>`. */
export const attempts = pgTable('attempts', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStart: ts('window_start').notNull(),
});

// ── Trips and items ─────────────────────────────────────────────────────────────────────────────

export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Short public code for the clean link /t/<code> (backlog 4.3). */
    code: text('code').notNull(),
    ownerId: uuid('owner_id').notNull().references(() => users.id),
    kind: tripKindEnum('kind').notNull(),
    status: tripStatusEnum('status').notNull().default('draft'),
    title: text('title').notNull(),
    originCity: text('origin_city').notNull(),
    originCountry: countryEnum('origin_country').notNull(),
    destinationCity: text('destination_city').notNull(),
    destinationCountry: countryEnum('destination_country').notNull(),
    departureDate: date('departure_date').notNull(),
    arrivalDate: date('arrival_date').notNull(),
    /** Bagasi: last drop-off day. Barang: last order day. Never after departure (backlog 2.1). */
    deadline: date('deadline').notNull(),
    currency: currencyEnum('currency').notNull(),
    /** Bagasi only. */
    totalKg: kg('total_kg'),
    pricePerKg: money('price_per_kg'),
    /** Category keys the provider accepts (Bagasi, backlog 2.3). Every other category is not accepted. */
    acceptedCategories: text('accepted_categories').array().notNull().default(sql`'{}'::text[]`),
    /** When the provider ticked the prohibited-items acknowledgement (backlog 2.4). */
    prohibitedAckAt: ts('prohibited_ack_at'),
    paymentDue: paymentDueEnum('payment_due').notNull().default('after_handover'),
    notes: text('notes'),
    coverImageId: uuid('cover_image_id'),
    /** Ticket or boarding pass the provider uploads; the admin approves it for a verified badge. */
    ticketProofId: uuid('ticket_proof_id'),
    ticketStatus: ticketStatusEnum('ticket_status').notNull().default('none'),
    ticketReviewedAt: ts('ticket_reviewed_at'),
    ticketReviewedBy: uuid('ticket_reviewed_by'),
    ticketNote: text('ticket_note'),
    /** Publishing past the free limit uses a bought slot (paid plans). */
    paidSlot: boolean('paid_slot').notNull().default(false),
    viewCount: integer('view_count').notNull().default(0),
    removedAt: ts('removed_at'),
    removedReason: text('removed_reason'),
    publishedAt: ts('published_at'),
    closedAt: ts('closed_at'),
    completedAt: ts('completed_at'),
    createdAt: created(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('trips_code_key').on(t.code),
    index('trips_owner_idx').on(t.ownerId),
    index('trips_open_idx').on(t.status, t.departureDate),
    check('trips_deadline_before_departure', sql`${t.deadline} <= ${t.departureDate}`),
    check('trips_arrival_after_departure', sql`${t.arrivalDate} >= ${t.departureDate}`),
    check('trips_bagasi_kg', sql`${t.kind} <> 'bagasi' or (${t.totalKg} > 0 and ${t.pricePerKg} >= 0)`),
  ],
);

/** A Barang item on a trip (backlog 2.2, 4.4). Quantity null means "no stated limit"; it is never reserved. */
export const items = pgTable(
  'items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id').notNull().references(() => trips.id),
    title: text('title').notNull(),
    price: money('price').notNull(),
    quantity: integer('quantity'),
    category: text('category').notNull(),
    subcategory: text('subcategory').notNull(),
    boughtIn: countryEnum('bought_in').notNull(),
    imageId: uuid('image_id'),
    videoId: uuid('video_id'),
    removedAt: ts('removed_at'),
    createdAt: created(),
  },
  (t) => [
    index('items_trip_idx').on(t.tripId),
    check('items_price', sql`${t.price} >= 0`),
    check('items_quantity', sql`${t.quantity} is null or ${t.quantity} > 0`),
  ],
);

/**
 * Pictures and short item videos, kept in Postgres (size caps in src/backend/input.ts). 'trip', 'item' and
 * 'item_video' are public; 'ticket' is the owner's and the admin's; the others belong to one order and are served
 * only to its buyer and provider (src/routes/media.$id.ts).
 */
export const media = pgTable('media', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: uuid('owner_id').notNull().references(() => users.id),
  kind: mediaKindEnum('kind').notNull(),
  orderId: uuid('order_id'),
  mime: text('mime').notNull(),
  data: bytea('data').notNull(),
  createdAt: created(),
});

// ── Orders ──────────────────────────────────────────────────────────────────────────────────────

/** A buyer's request on a trip, through to delivery. Status flow per kind is in src/lib/domain/orders.ts. */
export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id').notNull().references(() => trips.id),
    buyerId: uuid('buyer_id').notNull().references(() => users.id),
    /** Copied from the trip so status rules need no join. */
    kind: tripKindEnum('kind').notNull(),
    status: orderStatusEnum('status').notNull().default('requested'),
    /** Bagasi: declared weight and contents (category keys). */
    declaredKg: kg('declared_kg'),
    contents: text('contents').array(),
    /** Barang: the item and how many. */
    itemId: uuid('item_id').references(() => items.id),
    quantity: integer('quantity'),
    note: text('note'),
    recipientName: text('recipient_name').notNull(),
    recipientPhone: text('recipient_phone').notNull(),
    recipientAddress: text('recipient_address').notNull(),
    /** While 'requested', the kg are held until this time (backlog 3.1). */
    holdExpiresAt: ts('hold_expires_at'),
    /** Handover (backlog 3.4). */
    actualKg: kg('actual_kg'),
    handoverPhotoId: uuid('handover_photo_id'),
    handoverAt: ts('handover_at'),
    /** Barang purchase proof (flow step 4). */
    purchasePhotoId: uuid('purchase_photo_id'),
    receiptPhotoId: uuid('receipt_photo_id'),
    boughtAt: ts('bought_at'),
    /** Money, recorded only (backlog 4.1). */
    currency: currencyEnum('currency').notNull(),
    /** Bagasi: the price per kg when the buyer asked. A later price change on the trip is for new requests only. */
    pricePerKg: money('price_per_kg'),
    /** The trip's deadline when the buyer asked: moving it earlier does not take away free cancellation (4.8). */
    agreedDeadline: date('agreed_deadline').notNull(),
    itemPrice: money('item_price'),
    fee: money('fee'),
    amountDue: money('amount_due'),
    paymentStatus: paymentStatusEnum('payment_status').notNull().default('unpaid'),
    paymentDetailId: uuid('payment_detail_id').references(() => paymentDetails.id),
    paymentProofId: uuid('payment_proof_id'),
    paymentNote: text('payment_note'),
    paidAt: ts('paid_at'),
    trackingNumber: text('tracking_number'),
    providerNotes: text('provider_notes'),
    /** Cancellation after the deadline waits for the provider (backlog 4.8). */
    cancelRequestedAt: ts('cancel_requested_at'),
    /** The buyer's stars for the provider (backlog 4.5). */
    rating: smallint('rating'),
    ratedAt: ts('rated_at'),
    /** The provider's stars for the buyer. */
    buyerRating: smallint('buyer_rating'),
    buyerRatedAt: ts('buyer_rated_at'),
    acceptedAt: ts('accepted_at'),
    closedAt: ts('closed_at'),
    shippedAt: ts('shipped_at'),
    deliveredAt: ts('delivered_at'),
    createdAt: created(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('orders_trip_idx').on(t.tripId, t.status),
    index('orders_buyer_idx').on(t.buyerId, t.status),
    check('orders_kg', sql`(${t.declaredKg} is null or ${t.declaredKg} > 0) and (${t.actualKg} is null or ${t.actualKg} >= 0)`),
    check('orders_money', sql`coalesce(${t.itemPrice}, 0) >= 0 and coalesce(${t.fee}, 0) >= 0 and coalesce(${t.amountDue}, 0) >= 0`),
    check('orders_rating', sql`${t.rating} is null or ${t.rating} between 1 and 5`),
    check('orders_buyer_rating', sql`${t.buyerRating} is null or ${t.buyerRating} between 1 and 5`),
    check('orders_quantity', sql`${t.quantity} is null or ${t.quantity} > 0`),
  ],
);

/** Every change to an order, with who and when: the timeline and the change log (backlog 3.4, 4.8). */
export const orderEvents = pgTable(
  'order_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id),
    type: text('type').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>(),
    at: created(),
  },
  (t) => [index('order_events_order_idx').on(t.orderId, t.at)],
);

/** Request chat between the buyer and the provider of one order (backlog 1.1). */
export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id').references(() => users.id),
    body: text('body').notNull(),
    createdAt: created(),
  },
  (t) => [index('messages_order_idx').on(t.orderId, t.createdAt)],
);

// ── Platform ────────────────────────────────────────────────────────────────────────────────────

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body'),
    link: text('link'),
    readAt: ts('read_at'),
    createdAt: created(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)],
);

export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterId: uuid('reporter_id').notNull().references(() => users.id),
    targetType: reportTargetEnum('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    reason: text('reason').notNull(),
    note: text('note'),
    status: reportStatusEnum('status').notNull().default('open'),
    resolvedAt: ts('resolved_at'),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    createdAt: created(),
  },
  (t) => [index('reports_status_idx').on(t.status, t.createdAt)],
);

/** Numbers the product owner can change without a release (hold hours, limits). Defaults in src/lib/domain/settings.ts. */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
  updatedBy: uuid('updated_by').references(() => users.id),
});

/**
 * Wording the product owner supplies and edits (terms, privacy, safety guide, warnings). Plain text, rendered as
 * paragraphs, never as HTML. `version` goes up on every edit; sign-up stores the terms version accepted.
 */
export const texts = pgTable(
  'texts',
  {
    key: text('key').notNull(),
    version: integer('version').notNull(),
    body: text('body').notNull(),
    createdAt: created(),
    createdBy: uuid('created_by').references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.key, t.version] })],
);

/** Admin and security-relevant actions: blocks, removals, payment-detail changes, settings edits. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorId: uuid('actor_id').references(() => users.id),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    data: jsonb('data').$type<Record<string, unknown>>(),
    at: created(),
  },
  (t) => [index('audit_log_at_idx').on(t.at)],
);

/** Usage numbers without personal data (backlog 4.13): event name, trip, day. No user id, no IP. */
export const usageEvents = pgTable(
  'usage_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    name: text('name').notNull(),
    tripId: uuid('trip_id'),
    day: date('day').notNull().default(sql`current_date`),
  },
  (t) => [index('usage_events_day_idx').on(t.day, t.name)],
);

/**
 * Messages that would have gone out by email, SMS or WhatsApp when no provider is configured (development and the
 * test site). Shown at /dev/outbox only when DEMO_MODE is on. Never written on the live site: there, a missing
 * provider is an error.
 */
export const devOutbox = pgTable('dev_outbox', {
  id: uuid('id').primaryKey().defaultRandom(),
  channel: channelEnum('channel').notNull(),
  to: text('to').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  createdAt: created(),
});

// ── Kept from the demo (Pak Saleh, 2026-12-08: keep everything) ────────────────────────────────

/** A listing the user hearted. */
export const savedTrips = pgTable(
  'saved_trips',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').notNull().references(() => trips.id, { onDelete: 'cascade' }),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tripId] })],
);

/** A paid plan bought by a provider (Featured trip, slots, Pro, Promoted). Plan prices are in src/lib/domain/plans.ts. */
export const purchases = pgTable(
  'purchases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    kind: planKindEnum('kind').notNull(),
    tripId: uuid('trip_id').references(() => trips.id),
    amountIdr: integer('amount_idr').notNull(),
    method: text('method').notNull(),
    credits: integer('credits'),
    expiresAt: ts('expires_at'),
    createdAt: created(),
  },
  (t) => [index('purchases_user_idx').on(t.userId, t.kind)],
);

/** A brand-partnership enquiry from the pricing page. */
export const partnerLeads = pgTable('partner_leads', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id),
  company: text('company').notNull(),
  contactName: text('contact_name').notNull(),
  contact: text('contact').notNull(),
  message: text('message'),
  createdAt: created(),
});

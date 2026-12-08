import { z } from 'zod';
import { DEFAULT_CATEGORIES } from './categories';

/**
 * Numbers the product owner can change without a release (backlog: "a setting, not fixed in code").
 * Stored in the `settings` table; a missing key falls back to the default here.
 */
const categorySchema = z.object({
  key: z.string().min(1).max(40),
  label: z.string().min(1).max(60),
  customsWarning: z.boolean(),
  subcategories: z.array(z.object({ key: z.string().min(1).max(80), label: z.string().min(1).max(80) })).min(1).max(40),
});

const rate = z.object({ max: z.number().int().min(1).max(10_000), windowMinutes: z.number().int().min(1).max(10_080) });

export const SETTINGS = {
  /** How long a pending request holds its kg (backlog 3.1, 4.8). */
  holdHours: { schema: z.number().int().min(1).max(168), default: 24 },
  /** Trips a free provider may have Open at once (backlog 4.9). */
  freeActiveTrips: { schema: z.number().int().min(0).max(100), default: 1 },
  /** Hours before changed payment details apply to new orders (backlog 4.10). */
  paymentDetailDelayHours: { schema: z.number().int().min(0).max(720), default: 24 },
  /** Most pending requests a buyer with no completed order may have (backlog 4.11). */
  newBuyerMaxPending: { schema: z.number().int().min(1).max(100), default: 3 },
  /** Completed orders below which a provider shows "New" (backlog 4.11). */
  newProviderBelow: { schema: z.number().int().min(0).max(100), default: 3 },
  /** Paid plans (Featured, slots, Pro, Promoted). The Day 0 flows say paid features start on Day 1. */
  paidPlansEnabled: { schema: z.boolean(), default: false },
  categories: { schema: z.array(categorySchema).min(1).max(40), default: DEFAULT_CATEGORIES },
  /** Rate limits per user and per IP (backlog 1.7, 4.11). */
  rateLimits: {
    // `lead` is optional in the schema so values saved before it existed still parse (its default applies).
    schema: z
      .object({ signIn: rate, code: rate, request: rate, report: rate, signUp: rate, message: rate, lead: rate.optional() })
      .transform((v) => ({ ...v, lead: v.lead ?? { max: 5, windowMinutes: 60 } })),
    default: {
      signIn: { max: 5, windowMinutes: 15 },
      code: { max: 5, windowMinutes: 60 },
      signUp: { max: 10, windowMinutes: 60 },
      request: { max: 20, windowMinutes: 60 },
      report: { max: 10, windowMinutes: 60 },
      message: { max: 60, windowMinutes: 10 },
      /** Partnership enquiries from the pricing page. */
      lead: { max: 5, windowMinutes: 60 },
    },
  },
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]['schema']>;
export type RateAction = keyof SettingValue<'rateLimits'>;

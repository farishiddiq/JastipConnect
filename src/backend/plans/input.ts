/** Input schemas for the plans server functions. No server imports, so the browser bundle can load them. */
import { z } from 'zod';
import { id, optStr, str } from '../input';

export const purchaseInput = z.object({
  kind: z.enum(['boost', 'nff_single', 'nff_block', 'pro', 'promoted']),
  method: z.enum(['qris', 'va', 'card']),
  tripId: id.optional(),
});

export const leadInput = z.object({ company: str(120), contactName: str(80), contact: str(120), message: optStr(1500) });

/** Days counted back from today. Whole weeks at 84, so every weekly bar covers seven days. */
export const STATS_PERIODS = [7, 30, 84] as const;
export const statsInput = z.object({ days: z.literal(STATS_PERIODS) });

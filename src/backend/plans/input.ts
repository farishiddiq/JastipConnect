/** Input schemas for the plans server functions. No server imports, so the browser bundle can load them. */
import { z } from 'zod';
import { id, optStr, str } from '../input';

export const purchaseInput = z.object({
  kind: z.enum(['boost', 'nff_single', 'nff_block', 'pro', 'promoted']),
  method: z.enum(['qris', 'va', 'card']),
  tripId: id.optional(),
});

export const leadInput = z.object({ company: str(120), contactName: str(80), contact: str(120), message: optStr(1500) });

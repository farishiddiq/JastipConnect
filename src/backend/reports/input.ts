/** Input schemas for the reports server functions. No server imports, so the browser bundle can load them. */
import { z } from 'zod';
import { REPORT_REASONS } from '@/lib/domain/reports';
import { id, optStr } from '../input';

export const reportInput = z.object({
  targetType: z.enum(['trip', 'user', 'order']),
  targetId: id,
  reason: z.enum(REPORT_REASONS),
  note: optStr(1000),
});

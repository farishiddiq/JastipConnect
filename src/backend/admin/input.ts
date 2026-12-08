/** Input schemas for the admin server functions. No server imports, so the browser bundle can load them. */
import { z } from 'zod';
import { SETTINGS, type SettingKey } from '@/lib/domain/settings';
import { TEXT_KEYS } from '@/lib/domain/texts';
import { id, optStr, str } from '../input';

export const removeTripInput = z.object({ tripId: id, reason: str(300) });

export const blockInput = z.object({ userId: id, reason: str(300) });

export const ticketReviewInput = z.object({ tripId: id, approve: z.boolean(), note: optStr(300) });

export const settingInput = z.object({ key: z.enum(Object.keys(SETTINGS) as [SettingKey, ...SettingKey[]]), value: z.unknown() });

export const textInput = z.object({ key: z.enum(TEXT_KEYS), body: z.string().trim().min(1).max(50_000) });

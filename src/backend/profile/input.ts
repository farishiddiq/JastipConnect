/** Input schemas for the profile server functions. No server imports, so the browser bundle can load them. */
import { z } from 'zod';
import { imageDataUrl, optStr, str } from '../input';

export const profileInput = z.object({
  name: str(80),
  city: optStr(60),
  bio: optStr(500),
  /** A new picture, or null to remove it; absent keeps the current one. */
  avatar: imageDataUrl.nullable().optional(),
});

export const paymentInput = z.object({
  bankName: str(80),
  accountName: str(80),
  accountNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^[0-9A-Za-z]{4,34}$/, 'Nomor rekening hanya angka (atau IBAN), 4 sampai 34 karakter.')),
});

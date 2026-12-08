/**
 * Input checks shared by every server function (backlog 1.7: all input is checked on the server). Each server
 * function declares a zod schema built from these; nothing from the browser is trusted beyond it.
 */
import { z } from 'zod';

export const id = z.uuid();
/** Trimmed text with a length cap; "" is rejected. */
export const str = (max: number) => z.string().trim().min(1).max(max);
/** Optional trimmed text: "" means absent. */
export const optStr = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v || null);
/** A calendar day, YYYY-MM-DD. */
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

/**
 * A phone number as E.164. Accepts local Indonesian numbers (08…) and Saudi (05…) only with their country code,
 * so "0812…" becomes "+62812…". Spaces, dashes and brackets are dropped.
 */
export function normalizePhone(raw: string): string | null {
  let s = raw.replace(/[\s\-().]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (s.startsWith('08')) s = `+62${s.slice(1)}`;
  if (s.startsWith('62') || s.startsWith('966') || s.startsWith('61')) s = `+${s}`;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}
export const phone = z
  .string()
  .max(32)
  .transform((v, ctx) => {
    const n = normalizePhone(v);
    if (!n) {
      ctx.addIssue({ code: 'custom', message: 'Nomor telepon tidak valid. Contoh: +62 812 3456 7890' });
      return z.NEVER;
    }
    return n;
  });

export const money = z.number().finite().min(0).max(1_000_000_000);
export const kg = z.number().finite().gt(0).max(1000);
export const currency = z.enum(['IDR', 'SAR', 'AUD']);
export const country = z.enum(['SA', 'ID', 'AU']);

/** Largest picture accepted. The browser shrinks pictures to WebP well under this (src/lib/image.ts). */
export const IMAGE_MAX_BYTES = 400 * 1024;
/** Largest item video accepted. */
export const VIDEO_MAX_BYTES = 4 * 1024 * 1024;

const decodedSize = (s: string) => ((s.length - s.indexOf(',') - 1) * 3) / 4;
/** A picture as a data URL: PNG, JPEG or WebP only (never SVG, which can carry script). */
export const imageDataUrl = z
  .string()
  .max(Math.ceil((IMAGE_MAX_BYTES * 4) / 3) + 64)
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Format foto harus JPG, PNG atau WebP')
  .refine((s) => decodedSize(s) <= IMAGE_MAX_BYTES, 'Foto terlalu besar');
export const videoDataUrl = z
  .string()
  .max(Math.ceil((VIDEO_MAX_BYTES * 4) / 3) + 64)
  .regex(/^data:video\/(mp4|webm);base64,[A-Za-z0-9+/]+={0,2}$/, 'Format video harus MP4 atau WebM')
  .refine((s) => decodedSize(s) <= VIDEO_MAX_BYTES, 'Video terlalu besar');

/** Splits a checked data URL into mime type and bytes. */
export function decodeDataUrl(dataUrl: string) {
  const comma = dataUrl.indexOf(',');
  const mime = dataUrl.slice(5, dataUrl.indexOf(';'));
  return { mime, data: Buffer.from(dataUrl.slice(comma + 1), 'base64') };
}

/** A same-site path to return to after sign-in. Anything else (other hosts, "//", schemes) becomes "/". */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next.slice(0, 500);
}

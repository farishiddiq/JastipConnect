/**
 * Pictures and videos from the phone, ready to send to a server function. Every photo input uses these
 * (backlog 4.4: post from the shop floor; ADR 0001: the server re-checks type and size in src/backend/input.ts).
 *
 * - Photos are redrawn on a canvas and saved as WebP (JPEG where the browser cannot write WebP), shrunk until
 *   they are under IMAGE_LIMIT. Redrawing also drops the camera's EXIF data (location).
 * - Videos are sent as they are, MP4 or WebM, up to VIDEO_MAX_BYTES.
 */
import { VIDEO_MAX_BYTES, VIDEO_MAX_LABEL } from './domain/uploads';

/** Matches IMAGE_MAX_BYTES in src/backend/input.ts, with a little room to spare. */
const IMAGE_LIMIT = 390 * 1024;

/** Bytes a base64 data URL decodes to. */
export const dataUrlBytes = (s: string) => Math.floor(((s.length - s.indexOf(',') - 1) * 3) / 4);

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close(): void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* older browsers or HEIC: try an <img> below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Shrinks any photo (camera or gallery) to a WebP data URL under 400 KB, longest side at most `maxSide`.
 * Lowers the quality first, then the size, until it fits. Throws a readable error for files that are not pictures.
 */
export async function fileToWebpDataUrl(file: File, maxSide = 1280): Promise<string> {
  if (!file.type.startsWith('image/') && file.type !== '') throw new Error('Pilih file foto.');
  let img: Awaited<ReturnType<typeof decode>>;
  try {
    img = await decode(file);
  } catch {
    throw new Error('Foto tidak bisa dibaca. Coba foto lain (JPG, PNG atau WebP).');
  }
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser ini tidak bisa memproses foto.');
    let side = Math.min(maxSide, Math.max(img.width, img.height));
    for (let round = 0; round < 8; round++) {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      ctx.fillStyle = '#fff'; // transparent PNGs become white, not black, if JPEG is the fallback
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img.source, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.7, 0.58]) {
        let url = canvas.toDataURL('image/webp', quality);
        // Browsers that cannot write WebP return PNG: use JPEG instead.
        if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality);
        if (dataUrlBytes(url) <= IMAGE_LIMIT) return url;
      }
      side = Math.round(side * 0.75);
    }
    throw new Error('Foto terlalu besar. Coba foto lain.');
  } finally {
    img.close();
  }
}

/** Reads an item video (MP4 or WebM) as a data URL; refuses files over the limit. */
export async function fileToVideoDataUrl(file: File): Promise<string> {
  if (!/^video\/(mp4|webm)$/.test(file.type)) throw new Error('Video harus MP4 atau WebM.');
  if (file.size > VIDEO_MAX_BYTES) throw new Error(`Video maksimal ${VIDEO_MAX_LABEL}. Pilih klip yang lebih pendek.`);
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Video tidak bisa dibaca.'));
    r.readAsDataURL(file);
  });
}

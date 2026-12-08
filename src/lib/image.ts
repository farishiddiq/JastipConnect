/**
 * Minimal placeholder from workstream C (profile avatar, ticket proof). Workstream B owns this file and replaces it
 * with the full helper; the signature below is the agreed one.
 *
 * Shrinks a picture in the browser to WebP (longest side `maxSide`) and returns it as a data URL, so uploads stay
 * well under the server's cap (src/backend/input.ts IMAGE_MAX_BYTES).
 */
export async function fileToWebpDataUrl(file: File, maxSide = 1280): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/webp', quality);
    if (url.length < 500_000) return url;
  }
  return canvas.toDataURL('image/webp', 0.3);
}

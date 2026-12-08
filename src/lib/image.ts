/**
 * STUB (workstream A, minimal): workstream B owns this file and replaces it. Shrinks a picture in the browser to a
 * WebP data URL whose longest side is at most `maxSide`, so it fits the server's size cap (src/backend/input.ts).
 */
export async function fileToWebpDataUrl(file: File, maxSide = 1280): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/webp', q);
    if (url.startsWith('data:image/webp') && url.length < 500_000) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.6);
}

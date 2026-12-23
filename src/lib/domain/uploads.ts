/** Set by vite.config.ts at build time; absent in tests and scripts. */
declare const __VIDEO_MAX_MB__: number | undefined;

/**
 * Largest item video, in MB. 4 on our own server; 2.5 on Vercel, which refuses request bodies over 4.5 MB (a video
 * travels as base64, a third larger, next to the item's picture).
 */
export const VIDEO_MAX_MB = typeof __VIDEO_MAX_MB__ === 'undefined' ? 4 : __VIDEO_MAX_MB__;
export const VIDEO_MAX_BYTES = VIDEO_MAX_MB * 1024 * 1024;
/** For screens: "4 MB", "2,5 MB". */
export const VIDEO_MAX_LABEL = `${String(VIDEO_MAX_MB).replace('.', ',')} MB`;

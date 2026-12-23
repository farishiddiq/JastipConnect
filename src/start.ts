/**
 * Request and server-function middleware (secure by design, docs/adr/0002):
 * - security headers on every response (no framing, no sniffing, strict referrer, HSTS in production, CSP);
 * - CSRF: server functions only accept same-origin requests;
 * - errors: a refusal (HttpError, 401/403/404/429) keeps its message; anything unexpected is reported
 *   (src/backend/monitoring.ts) and the browser only sees a generic message, so internals never leak.
 */
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';

const CSP = [
  "default-src 'self'",
  // TanStack Start inlines its hydration script.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = createMiddleware().server(async ({ next }) => {
  const result = await next();
  const h = result.response.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(self), geolocation=(), microphone=()');
  if (!h.has('Content-Security-Policy')) h.set('Content-Security-Policy', CSP);
  if (process.env.NODE_ENV === 'production') h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  return result;
});

/** Vercel runs nothing between requests, so due jobs run just before one is answered (src/backend/jobs.ts). */
const jobs = createMiddleware().server(async ({ next }) => {
  if (process.env.VERCEL === '1') await (await import('./backend/jobs')).runDueJobs();
  return next();
});

const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' });

const errors = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    const { HttpError } = await import('./backend/errors');
    if (error instanceof HttpError) throw new Error(error.message);
    // Redirects and not-found from the router pass through.
    if (error && typeof error === 'object' && ('isRedirect' in error || 'isNotFound' in error || error instanceof Response)) throw error;
    const { reportError } = await import('./backend/monitoring');
    reportError(error, 'serverFn');
    throw new Error('Terjadi kesalahan. Coba lagi sebentar lagi.');
  }
});

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders, csrf, jobs],
  functionMiddleware: [errors],
}));

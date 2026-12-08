/**
 * An error whose message is safe and useful to show the user (validation, a rule refused). Anything else thrown
 * in a server function is a bug: it is logged and reported (src/backend/monitoring.ts), and the user sees a
 * generic message, so internals never leak.
 */
export class UserError extends Error {
  constructor(message: string, public readonly code: string = 'refused') {
    super(message);
  }
}

/** A refused request with an HTTP status: not signed in (401), not allowed (403), not found (404), throttled (429). */
export class HttpError extends Error {
  constructor(public readonly statusCode: 401 | 403 | 404 | 429, message: string) {
    super(message);
  }
}

export type Outcome<T extends object = Record<never, never>> = ({ ok: true } & T) | { ok: false; error: string; code: string };

/** Runs `fn` and turns a thrown `UserError` into `{ ok: false, error }`. Inside a transaction, throwing also rolls it back. */
export async function safe<T extends object = Record<never, never>>(fn: () => Promise<T | void>): Promise<Outcome<T>> {
  try {
    const v = await fn();
    return { ok: true, ...(v ?? {}) } as Outcome<T>;
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message, code: e.code };
    throw e;
  }
}

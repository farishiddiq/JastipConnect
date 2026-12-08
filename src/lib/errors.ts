/** The message to show for a failed server call (refusals carry a safe message; see src/start.ts). */
export function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  return 'Terjadi kesalahan. Coba lagi.';
}

/** Unwraps an action Outcome: returns it when ok, throws its message otherwise (for react-query mutations). */
export function unwrap<T extends { ok: boolean }>(o: T): Extract<T, { ok: true }> {
  if (!o.ok) throw new Error((o as unknown as { error: string }).error);
  return o as Extract<T, { ok: true }>;
}

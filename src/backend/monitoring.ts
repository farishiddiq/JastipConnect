/**
 * Error monitoring with alerts (backlog 1.7). Every unexpected server error is logged; the first of each kind in
 * a 15-minute window is emailed to ALERT_EMAIL. Without ALERT_EMAIL errors are only logged.
 * A hosted service (e.g. Sentry) can replace this by setting it up in reportError alone.
 */
const lastSent = new Map<string, number>();
const QUIET_MS = 15 * 60_000;

export function reportError(error: unknown, where: string) {
  console.error(`[${where}]`, error);
  const to = process.env.ALERT_EMAIL;
  if (!to) return;
  const message = error instanceof Error ? error.message : String(error);
  const key = `${where}:${message}`.slice(0, 300);
  const now = Date.now();
  if ((lastSent.get(key) ?? 0) > now - QUIET_MS) return;
  lastSent.set(key, now);
  const stack = error instanceof Error ? (error.stack ?? '') : '';
  void import('./messaging/send')
    .then(({ send }) => send({ channel: 'email', to, subject: `JastipConnect error: ${message}`, body: `${where}\n\n${stack}` }))
    .catch((e) => console.error('[monitoring] alert email failed', e));
}

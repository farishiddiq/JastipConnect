/**
 * Hosted Postgres (Neon) adds `channel_binding` to its connection string. postgres.js would send it to the server as
 * a setting, which a connection pooler may refuse, so it is dropped here. `sslmode` stays and is honoured.
 */
export function databaseUrl(raw: string): string {
  if (!raw.includes('channel_binding=')) return raw;
  const url = new URL(raw);
  url.searchParams.delete('channel_binding');
  return url.toString();
}

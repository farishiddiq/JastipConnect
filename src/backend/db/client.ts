import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../env';
import * as schema from './schema';
import { databaseUrl } from './url';

/** Lazily created so importing this module never needs DATABASE_URL (e.g. at build time). */
function connect(max: number) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  // On Vercel instances come and go, so idle connections are given back. Its databases sit behind a pooler, where
  // prepared statements are not always available.
  const hosted = env.vercel() ? { idle_timeout: 20, prepare: false } : {};
  return drizzle(postgres(databaseUrl(url), { max, onnotice: () => {}, ...hosted }), { schema });
}

let instance: ReturnType<typeof connect> | undefined;
export const getDb = () => {
  if (!instance) {
    instance = connect(10);
    void import('../jobs').then((j) => j.startJobs());
  }
  return instance;
};

let side: ReturnType<typeof connect> | undefined;
/**
 * A small pool for writes that must commit even when the action around them rolls back (rate-limit counters).
 * Taking them from `getDb` while ten actions each hold a connection would leave every one of them waiting.
 */
export const getSideDb = () => (side ??= connect(2));

/** Tests swap in an in-process Postgres (src/backend/testing/db.ts). */
export function useDbForTests(db: Db) {
  instance = db;
  side = db;
}

export type Db = ReturnType<typeof connect>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Either the pool or an action's transaction: what helpers take. */
export type DbOrTx = Db | Tx;

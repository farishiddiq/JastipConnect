/** Applies pending migrations from drizzle/ (`npm run db:migrate`, also run on deploy). */
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { databaseUrl } from '../src/backend/db/url';

try {
  process.loadEnvFile();
} catch {
  /* DATABASE_URL may already be set */
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (.env)');
const sql = postgres(databaseUrl(url), { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(sql), { migrationsFolder: './drizzle' });
  console.log('Migrations applied.');
} catch (error) {
  console.error('Migration failed:', error);
  process.exitCode = 1;
} finally {
  await sql.end();
}

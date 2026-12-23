/**
 * The build Vercel runs (vercel.json, docs/deploy.md): builds the app and, for a production deployment, applies the
 * migrations. An empty database on a DEMO_MODE site is also given the demo data; one that has users is never reseeded.
 * Preview deployments only build, so a branch can never change the production database.
 */
import { execSync } from 'node:child_process';
import postgres from 'postgres';
import { databaseUrl } from '../src/backend/db/url';

const run = (command: string, env = process.env) => execSync(command, { stdio: 'inherit', env });
const production = process.env.VERCEL_ENV === 'production';
// Neon's Vercel integration also sets a direct (unpooled) address, the better one for migrations.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (production && (!url || !process.env.DATABASE_URL))
  throw new Error('DATABASE_URL is not set for Production. Add a Postgres database to the Vercel project (docs/deploy.md).');

run('npm run build');

if (production && url) {
  const env = { ...process.env, DATABASE_URL: url };
  run('npm run db:migrate', env);
  if (process.env.DEMO_MODE === 'true') {
    const sql = postgres(databaseUrl(url), { max: 1 });
    const [{ empty }] = await sql`select not exists (select 1 from users) as empty`;
    await sql.end();
    if (empty) run('npx tsx src/backend/db/seed.ts', env);
    else console.log('The database already has users; demo data left as it is.');
  }
}

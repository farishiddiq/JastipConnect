/**
 * Sets up the local test site (ADR 0004): creates jastipconnect_test on the dev Postgres server if missing, writes
 * .env.test (git-ignored), migrates and seeds it. Unlike the e2e database it is never dropped; run again to reseed.
 * Start the site with `npm run build` then `npm run test-site`. Refuses any host but localhost.
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import postgres from 'postgres';

const DB = 'jastipconnect_test';
const PORT = 3001;
try {
  process.loadEnvFile();
} catch {
  /* DATABASE_URL may already be set */
}
const devUrl = process.env.DATABASE_URL;
if (!devUrl) throw new Error('DATABASE_URL is not set (.env)');
const url = new URL(devUrl);
url.pathname = `/${DB}`;
const adminUrl = new URL(devUrl);
adminUrl.pathname = '/postgres';
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Refusing to set up the test site on a non-local host');

const admin = postgres(adminUrl.toString(), { max: 1 });
const [found] = await admin`select 1 from pg_database where datname = ${DB}`;
if (!found) await admin.unsafe(`create database ${DB}`);
await admin.end();

// Production build and settings, plus DEMO_MODE: the same app as the live site with the demo tools on.
writeFileSync('.env.test', `DATABASE_URL="${url}"\nAPP_URL="http://localhost:${PORT}"\nDEMO_MODE="true"\nNODE_ENV="production"\nPORT="${PORT}"\n`);
const env = { ...process.env, DATABASE_URL: url.toString(), NODE_ENV: 'production', DEMO_MODE: 'true' };
execSync('npx tsx scripts/migrate.mts', { stdio: 'inherit', env });
execSync('npx tsx src/backend/db/seed.ts', { stdio: 'inherit', env });
console.log(`Ready: ${DB}. Run \`npm run build\` then \`npm run test-site\` → http://localhost:${PORT}`);

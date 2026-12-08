/**
 * Recreates the throwaway end-to-end database (jastipconnect_e2e) on the dev Postgres server, migrates and seeds
 * it, and writes .env.e2e (git-ignored) for `npm run e2e:dev`. Refuses any host but localhost.
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import postgres from 'postgres';

const E2E_DB = 'jastipconnect_e2e';
try {
  process.loadEnvFile();
} catch {
  /* DATABASE_URL may already be set */
}
const devUrl = process.env.DATABASE_URL;
if (!devUrl) throw new Error('DATABASE_URL is not set (.env)');
const e2eUrl = new URL(devUrl);
e2eUrl.pathname = `/${E2E_DB}`;
const adminUrl = new URL(devUrl);
adminUrl.pathname = '/postgres';
if (!['localhost', '127.0.0.1'].includes(e2eUrl.hostname)) throw new Error('Refusing to recreate a database on a non-local host');

const admin = postgres(adminUrl.toString(), { max: 1 });
await admin.unsafe(`drop database if exists ${E2E_DB} with (force)`);
await admin.unsafe(`create database ${E2E_DB}`);
await admin.end();

writeFileSync('.env.e2e', `DATABASE_URL="${e2eUrl}"\nAPP_URL="http://localhost:5174"\nDEMO_MODE="true"\n`);
const env = { ...process.env, DATABASE_URL: e2eUrl.toString() };
execSync('npx tsx scripts/migrate.mts', { stdio: 'inherit', env });
execSync('npx tsx src/backend/db/seed.ts', { stdio: 'inherit', env });
console.log(`Ready: ${E2E_DB}. Start the app on it with: npm run e2e:dev`);

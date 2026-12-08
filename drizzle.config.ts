import { defineConfig } from 'drizzle-kit';

try {
  process.loadEnvFile();
} catch {
  /* DATABASE_URL may already be set */
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/backend/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});

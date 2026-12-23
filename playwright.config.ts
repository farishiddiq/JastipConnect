import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a real Postgres (backlog 4.12). `npm run test:e2e` recreates jastipconnect_e2e
 * (scripts/e2e-db.mts), then this starts the app on it at :5174 and runs the specs one at a time.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5174', actionTimeout: 30_000, navigationTimeout: 60_000, trace: 'retain-on-failure', locale: 'id-ID', timezoneId: 'Asia/Jakarta' },
  projects: [
    { name: 'warmup', testMatch: /warmup\.setup\.ts/ },
    { name: 'flows', dependencies: ['warmup'], testIgnore: /desktop\.spec\.ts/, use: { ...devices['Pixel 7'] } },
    // The same flows at desktop size, plus desktop.spec.ts. The concurrency spec has no screen.
    { name: 'desktop', dependencies: ['warmup'], testIgnore: /concurrency\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  // Wait for the port, not a page: an HTTP probe that lands while nitro is still starting gets a 503 and the
  // readiness check never recovers. The warmup project then loads every route before the flows run.
  webServer: { command: 'npm run e2e:dev', port: 5174, timeout: 180_000, reuseExistingServer: !process.env.CI },
});

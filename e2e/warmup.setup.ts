import { test as setup } from '@playwright/test';

/**
 * The dev server compiles each route and pre-bundles new dependencies on first visit, and may reload the page
 * when it does. Visit every screen once before the flows run, so a reload cannot land in the middle of a test.
 */
setup('warm up the dev server', async ({ page }) => {
  setup.setTimeout(240_000);
  for (let round = 0; round < 2; round++)
    for (const path of ['/', '/explore', '/t/RUHCGK01', '/t/JEDCGK01', '/trips/new', '/trips', '/orders', '/dashboard', '/statistik', '/dev/outbox', '/auth?token=x']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
    }
});

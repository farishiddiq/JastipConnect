import { expect, test } from '@playwright/test';
import { asDemo, newPage, resetDemo } from './helpers';

/** Statistics are part of Jastiper Pro: locked for others, open after buying Pro, and different per period. */
test('Statistics: locked without Pro, numbers with Pro, period in the address', async ({ browser }) => {
  const page = await newPage(browser);
  await resetDemo(page);

  // Andi has no Pro.
  await asDemo(page, 'Andi');
  await page.goto('/dashboard');
  await page.getByRole('link', { name: /^Statistik/ }).click();
  await expect(page).toHaveURL(/\/statistik/);
  await expect(page.getByRole('heading', { name: 'Bagian dari Jastiper Pro' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Per trip' })).toHaveCount(0);

  await page.getByRole('link', { name: /^Lihat Pro/ }).click();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Pilih Jastiper Pro' }).click();
  await page.getByRole('button', { name: /^Bayar/ }).click();
  await page.getByRole('link', { name: 'Lihat statistik' }).click();
  await expect(page.getByRole('heading', { name: 'Per trip' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Produk Australia/ })).toBeVisible();
  // Someone else's trip never shows.
  await expect(page.getByText('Kurma dan cokelat dari Jeddah')).toHaveCount(0);

  await page.getByRole('tab', { name: '7 hari' }).click();
  await expect(page).toHaveURL(/days=7/);
  await expect(page.getByText(/di 7 hari sebelumnya/).first()).toBeVisible();
  await page.getByText('Lihat sebagai tabel').click();
  await expect(page.getByRole('rowheader')).toHaveCount(7 + (await page.locator('a[href*="/sheet"]').count()));
});

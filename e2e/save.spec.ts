import { expect, test } from '@playwright/test';
import { asDemo, newPage, resetDemo, toast } from './helpers';

/** The heart on a listing: a guest is asked to sign in; a client saves from Jelajahi and removes from the trip page. */
test('Save: guest signs in first, client saves from explore, sees it in Tersimpan, removes it on the trip page', async ({ browser }) => {
  const page = await newPage(browser);
  await resetDemo(page);
  await page.goto('/explore');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Simpan listing' }).first().click();
  await expect(page.getByRole('dialog')).toContainText('Masuk untuk menyimpan listing.');

  await asDemo(page, 'Aisyah');
  await page.goto('/explore');
  await page.waitForLoadState('networkidle');
  const card = page.getByRole('article').filter({ has: page.getByRole('button', { name: 'Simpan listing' }) }).first();
  const link = card.locator('a[href^="/t/"]');
  const href = (await link.getAttribute('href'))!;
  await card.getByRole('button', { name: 'Simpan listing' }).click();
  await toast(page, 'Disimpan');
  await expect(page).toHaveURL(/\/explore/); // the heart does not open the trip

  await page.goto('/saved');
  await expect(page.locator(`main a[href="${href}"]`)).toBeVisible();

  await page.goto(href);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Hapus dari simpanan' }).click();
  await toast(page, 'Dihapus dari simpanan');
  await page.goto('/saved');
  await page.waitForLoadState('networkidle');
  await expect(page.locator(`main a[href="${href}"]`)).toHaveCount(0);
});

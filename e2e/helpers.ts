import { expect, type Browser, type Page } from '@playwright/test';

/** A 1×1 PNG, enough for photo inputs (handover, payment proof). */
export const PNG = {
  name: 'bukti.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'),
};

export const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** A fresh browser with its own cookies, so provider and buyer are signed in side by side. */
export async function newPage(browser: Browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  return page;
}

/** Signs in as a seeded account with "Akun demo" in the footer (test site only). */
export async function asDemo(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Akun demo' }).click();
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.waitForLoadState('networkidle');
}

/** Opens the newest magic link sent to `to`, read from the dev outbox, and finishes signing in. */
export async function openMagicLink(page: Page, to: string) {
  await page.goto('/dev/outbox');
  const card = page.locator('div.rounded-3xl', { hasText: to }).first();
  const link = card.locator('a[href*="/auth?token="]').first();
  await expect(link).toBeVisible();
  await page.goto((await link.getAttribute('href'))!);
  await page.getByRole('button', { name: 'Lanjut masuk' }).click();
}

export async function toast(page: Page, text: string | RegExp) {
  await expect(page.locator('[data-sonner-toast]', { hasText: text }).first()).toBeVisible();
}

/** Resets the test site's data to the seed with "Reset data demo" (test site only), so a spec can run again. */
export async function resetDemo(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Akun demo' }).click();
  await page.getByRole('button', { name: 'Reset data demo' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.waitForLoadState('networkidle');
}

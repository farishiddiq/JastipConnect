import { expect, test } from '@playwright/test';
import { asDemo, day, newPage } from './helpers';

/**
 * The Barang Day 0 flow (backlog 4.12, docs/flows/barang_day0_flow.png): Browse → Request → Confirm → Buy → Pay →
 * Ship → Deliver. The item screens, the Barang request form and the accept/bought panel are workstream B's; the
 * steps that need them are marked fixme until B's branch is merged.
 */
test('Barang: post a trip with the wizard and reach the item step; the listing opens without login', async ({ browser }) => {
  const provider = await newPage(browser);
  const title = `Barang e2e ${Date.now()}`;
  await asDemo(provider, 'Nadia Rahma');
  await provider.goto('/trips/new');
  await provider.getByRole('radio', { name: /Jastip Barang/ }).click();
  await provider.getByRole('button', { name: 'Lanjut' }).click();
  await provider.getByLabel('Judul').fill(title);
  await provider.getByLabel('Kota asal').fill('Jeddah');
  await provider.getByLabel('Kota tujuan').fill('Surabaya');
  await provider.getByLabel('Berangkat').fill(day(10));
  await provider.getByLabel('Tiba').fill(day(11));
  await provider.getByLabel('Batas pesan').fill(day(8));
  await provider.getByRole('button', { name: 'Lanjut' }).click();
  // Barang skips the kg step: straight to details and the prohibited-items acknowledgement.
  await provider.getByLabel(/daftar barang terlarang/).check();
  await provider.getByRole('button', { name: 'Simpan draf' }).click();
  await expect(provider.getByText('Draf tersimpan')).toBeVisible();
  await expect(provider.getByRole('link', { name: 'Tambah barang' })).toHaveAttribute('href', /\/trips\/[0-9a-f-]{36}\/items/);

  // The seeded Barang trip opens without login.
  const visitor = await newPage(browser);
  await visitor.goto('/t/JEDCGK01');
  await expect(visitor.getByRole('heading', { name: 'Kurma dan cokelat dari Jeddah' })).toBeVisible();
});

test.fixme('Barang: request an item, accept with price and fee, bought with photos, pay, ship, deliver, rate', async () => {
  // Needs workstream B: the items section and request form on /t/<code> (TripItems), and the accept-with-price and
  // "Sudah dibeli" panel on the order page (BarangOrderPanel). Once merged, follow bagasi.spec.ts: buyer requests
  // "Kurma Ajwa 1 kg" on /t/JEDCGK01 with sign-up at request, Nadia accepts with a final price and fee, marks it
  // bought with item and receipt photos, buyer pays with proof, Nadia marks paid, ships from the order sheet,
  // marks delivered, buyer rates.
});

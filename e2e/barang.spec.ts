import { expect, test } from '@playwright/test';
import { asDemo, day, newPage, openMagicLink, PNG, resetDemo, toast } from './helpers';

/**
 * The Barang Day 0 flow (backlog 4.12, docs/flows/barang_day0_flow.png): Browse → Request → Confirm → Buy → Pay →
 * Ship → Deliver, with two people in two browsers.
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

test('Barang: request an item, accept with price and fee, bought with photos, pay, ship, deliver, rate', async ({ browser }) => {
  const provider = await newPage(browser);
  const buyer = await newPage(browser);
  const email = `klienbarang${Date.now()}@contoh.id`;
  await resetDemo(provider);
  await asDemo(provider, 'Nadia Rahma');

  // 1 Browse: the items show with photo, price, what is left and their category, without login.
  await buyer.goto('/t/JEDCGK01');
  await buyer.waitForLoadState('networkidle');
  const card = buyer.locator('li', { hasText: 'Kurma Ajwa 1 kg' });
  await expect(card).toContainText('Tersisa');
  await expect(card).toContainText('Kurma dan buah kering');

  // 2 Request: item and quantity, recipient; signing up at request keeps the draft (1.5).
  await card.getByRole('button', { name: 'Request' }).click();
  await buyer.getByRole('button', { name: 'Tambah jumlah' }).click();
  await buyer.getByLabel('Nama penerima').fill('Ibu Sari');
  await buyer.getByLabel('Nomor HP penerima').fill('081311112222');
  await buyer.getByLabel('Alamat penerima').fill('Jl. Melati 1, Jakarta');
  await buyer.getByRole('button', { name: 'Lanjut kirim request' }).click();
  await buyer.locator('#signin-target').fill(email);
  await buyer.locator('#signin-name').fill('Klien Barang');
  await buyer.locator('#signin-phone').fill('081299990001');
  await buyer.getByLabel(/Saya setuju/).check();
  await buyer.getByRole('button', { name: 'Kirim link masuk' }).click();
  await expect(buyer.getByText('Cek email Anda')).toBeVisible();
  await openMagicLink(buyer, email);
  await expect(buyer).toHaveURL(/\/t\/JEDCGK01/);
  await expect(buyer.getByLabel('Alamat penerima')).toHaveValue('Jl. Melati 1, Jakarta');
  await buyer.getByRole('button', { name: 'Kirim request' }).click();
  await expect(buyer).toHaveURL(/\/orders\/[0-9a-f-]{36}/);
  const orderUrl = new URL(buyer.url()).pathname;
  // No bank details before the provider accepts.
  await expect(buyer.getByText('BCA', { exact: true })).toHaveCount(0);

  // 3 Confirm: the provider sets the final price and fee and accepts with one tap.
  await provider.goto(orderUrl);
  await provider.locator('#bo-price').fill('170');
  await provider.locator('#bo-fee').fill('20');
  await provider.getByRole('button', { name: 'Terima', exact: true }).click();
  await provider.getByRole('button', { name: 'Ya, terima' }).click();
  await toast(provider, 'Request diterima');

  // 4 Buy: item photo and receipt photo as proof.
  await provider.getByLabel('Foto barang: pilih dari galeri').setInputFiles(PNG);
  await provider.getByLabel('Foto struk: pilih dari galeri').setInputFiles(PNG);
  await provider.getByRole('button', { name: 'Tandai sudah dibeli' }).click();
  await toast(provider, 'Ditandai sudah dibeli');

  // 5 Pay: the buyer sees both photos, the total and the bank details, and uploads proof.
  await buyer.reload();
  await expect(buyer.getByText('Bukti pembelian')).toBeVisible();
  await expect(buyer.getByText('Total dibayar ke penyedia')).toBeVisible();
  await expect(buyer.getByTestId('amount-due')).toContainText('190');
  await expect(buyer.getByText('BCA', { exact: true })).toBeVisible();
  await buyer.getByTestId('proof-input').setInputFiles(PNG);
  await buyer.getByRole('button', { name: 'Kirim bukti bayar' }).click();
  await toast(buyer, 'Bukti terkirim');
  await provider.reload();
  await provider.getByRole('button', { name: 'Tandai lunas' }).click();
  await toast(provider, 'Ditandai lunas');

  // 6 Ship from the order sheet (one tap tells every buyer), then delivered.
  await provider.goto('/trips');
  await provider.locator('li', { hasText: 'Kurma dan cokelat dari Jeddah' }).getByRole('link', { name: 'Lembar order' }).click();
  await expect(provider.getByRole('link', { name: 'Klien Barang', exact: true })).toBeVisible();
  await provider.getByRole('button', { name: /Kirim semua/ }).click();
  await provider.getByLabel('Nomor resi (opsional)').fill('SPX777');
  await provider.getByRole('button', { name: /Tandai \d+ dikirim/ }).click();
  await toast(provider, /order dikirim/);
  await provider.goto(orderUrl);
  await provider.getByRole('button', { name: 'Tandai sampai' }).click();
  await provider.getByRole('button', { name: 'Ya, sampai' }).click();
  await toast(provider, 'Sampai');

  // 7 Receive and rate.
  await buyer.reload();
  await expect(buyer.getByText('SPX777')).toBeVisible();
  await buyer.getByRole('radio', { name: '5 bintang' }).click();
  await buyer.getByRole('button', { name: 'Kirim rating' }).click();
  await toast(buyer, 'Rating terkirim');
});

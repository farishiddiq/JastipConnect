import { expect, test } from '@playwright/test';
import { asDemo, day, newPage, openMagicLink, PNG, resetDemo, toast } from './helpers';

/**
 * The Bagasi Day 0 flow end to end (backlog 4.12, docs/flows/bagasi_day0_flow.png): Post → Discover → Request
 * (sign-up at request) → Confirm → Handover → Pay → Deliver, with two people in two browsers.
 */
test('Bagasi: post, request with sign-up, accept, drop-off, weigh, pay, ship, deliver, rate', async ({ browser }) => {
  const provider = await newPage(browser);
  const buyer = await newPage(browser);
  const title = `Bagasi e2e ${Date.now()}`;
  const email = `klien${Date.now()}@contoh.id`;

  // 1 Post: the provider drafts a trip with the wizard. The free limit refuses a second open trip.
  await resetDemo(provider);
  // Andi has no paid plan or slot credits and one open trip, so the free limit applies (Ahmad is Pro in the demo seed).
  await asDemo(provider, 'Andi Wijaya');
  await provider.goto('/trips/new');
  await provider.getByRole('radio', { name: /Jastip Bagasi/ }).click();
  await provider.getByRole('button', { name: 'Lanjut' }).click();
  await provider.getByLabel('Judul').fill(title);
  await provider.getByLabel('Kota asal').fill('Melbourne');
  await provider.getByLabel('Kota tujuan').fill('Jakarta');
  await provider.getByLabel('Berangkat').fill(day(14));
  await provider.getByLabel('Tiba').fill(day(15));
  await provider.getByLabel('Batas drop-off').fill(day(16));
  await provider.getByRole('button', { name: 'Lanjut' }).click();
  await expect(provider.getByText('Batas tidak boleh setelah tanggal berangkat.')).toBeVisible();
  await provider.getByLabel('Batas drop-off').fill(day(12));
  await provider.getByRole('button', { name: 'Lanjut' }).click();
  await provider.getByLabel('Total kg').fill('10');
  await provider.getByLabel(/Harga per kg/).fill('40');
  await provider.getByLabel('Makanan').check();
  await provider.getByLabel('Barang', { exact: true }).check();
  await provider.getByRole('button', { name: 'Lanjut' }).click();
  await provider.getByLabel(/daftar barang terlarang/).check();
  await provider.getByRole('button', { name: 'Simpan draf' }).click();
  await expect(provider.getByText('Draf tersimpan')).toBeVisible();
  await provider.getByRole('button', { name: 'Terbitkan sekarang' }).click();
  await expect(provider.getByRole('alert')).toContainText('Akun gratis dapat memiliki 1 trip aktif.');

  // Close the seeded trip, then publish the new one.
  await provider.goto('/trips');
  await provider.locator('li', { hasText: 'Produk Australia, PO Melbourne' }).getByRole('button', { name: /^Aksi lain/ }).click();
  await provider.getByRole('menuitem', { name: 'Tutup trip' }).click();
  await provider.getByRole('button', { name: 'Ya, tutup trip' }).click();
  await toast(provider, 'Trip ditutup');
  const row = provider.locator('li', { hasText: title });
  await row.getByRole('button', { name: 'Terbitkan' }).click();
  await toast(provider, 'Trip diterbitkan');
  const href = await row.getByRole('link', { name: 'Lihat' }).getAttribute('href');
  const code = href!.split('/t/')[1]!;

  // 2 Discover: the clean link opens without login, shows live kg left, and leaks no contact details.
  const html = await (await buyer.request.get(`/t/${code}`)).text();
  expect(html).toContain('og:image');
  expect(html).toContain('sisa 10 kg');
  for (const secret of ['+61433019274', 'andi@demo.jastip.id', '002301234567509']) expect(html).not.toContain(secret);
  await buyer.goto(`/t/${code}`);
  await buyer.waitForLoadState('networkidle');
  await expect(buyer.getByTestId('kg-left')).toContainText('10 kg');

  // 3 Request: contents only from accepted categories; signing up at request keeps the draft (1.5).
  await buyer.getByRole('button', { name: 'Request titip' }).click();
  await expect(buyer.getByLabel(/Elektronik/)).toBeDisabled();
  await buyer.getByLabel('Perkiraan berat (kg)').fill('12');
  await expect(buyer.getByText('Sisa bagasi hanya 10 kg.')).toBeVisible();
  await buyer.getByLabel('Perkiraan berat (kg)').fill('3');
  await buyer.getByLabel(/^Makanan/).check();
  await expect(buyer.getByRole('note')).toContainText('bea cukai');
  await buyer.getByLabel('Nama penerima').fill('Ibu Sari');
  await buyer.getByLabel('Nomor HP penerima').fill('081311112222');
  await buyer.getByLabel('Alamat penerima').fill('Jl. Melati 1, Jakarta');
  await buyer.getByRole('button', { name: 'Lanjut: masuk dan kirim' }).click();
  await buyer.locator('#signin-target').fill(email);
  await buyer.locator('#signin-name').fill('Klien Uji');
  await buyer.locator('#signin-phone').fill('081299990000');
  await buyer.getByLabel(/Saya setuju/).check();
  await buyer.getByRole('button', { name: 'Kirim link masuk' }).click();
  await expect(buyer.getByText('Cek email Anda')).toBeVisible();
  await openMagicLink(buyer, email);
  await expect(buyer).toHaveURL(new RegExp(`/t/${code}`));
  await expect(buyer.getByLabel('Alamat penerima')).toHaveValue('Jl. Melati 1, Jakarta');
  await buyer.getByRole('button', { name: 'Kirim request' }).click();
  await expect(buyer).toHaveURL(/\/orders\/[0-9a-f-]{36}/);
  const orderUrl = new URL(buyer.url()).pathname;
  await expect(buyer.getByText('Menunggu jawaban penyedia.')).toBeVisible();

  // 4 Confirm: the provider sees the whole request on one screen and accepts.
  await provider.goto(orderUrl);
  await expect(provider.getByText(/ingin titip 3 kg/)).toBeVisible();
  await provider.getByRole('button', { name: 'Terima', exact: true }).click();
  await provider.getByRole('button', { name: 'Ya, terima' }).click();
  await toast(provider, 'Request diterima');

  // 5 Handover: dropped off, then weighed with a photo; the difference shows.
  await provider.getByRole('button', { name: 'Tandai diserahkan' }).click();
  await provider.getByRole('button', { name: 'Ya, diserahkan' }).click();
  await toast(provider, 'Diserahkan');
  await provider.getByRole('button', { name: 'Timbang', exact: true }).click();
  await provider.getByLabel('Berat aktual (kg)').fill('3.4');
  await provider.locator('input[type=file]').setInputFiles(PNG);
  await expect(provider.getByAltText('Foto timbangan')).toBeVisible();
  await provider.getByRole('button', { name: 'Simpan berat' }).click();
  await expect(provider.getByTestId('actual-kg')).toContainText('3,4 kg');
  await expect(provider.getByText('Selisih +0,4 kg')).toBeVisible();

  // 6 Pay: the buyer sees the amount due and the bank details, and uploads proof.
  await buyer.reload();
  await expect(buyer.getByTestId('actual-kg')).toContainText('3,4 kg');
  await expect(buyer.getByTestId('amount-due')).toContainText('136 SAR');
  await expect(buyer.getByText('BRI', { exact: true })).toBeVisible();
  await buyer.getByTestId('proof-input').setInputFiles(PNG);
  await buyer.getByRole('button', { name: 'Kirim bukti bayar' }).click();
  await toast(buyer, 'Bukti terkirim');

  await provider.reload();
  const proof = provider.getByAltText('Bukti transfer dari klien');
  await expect(proof).toBeVisible();
  // The picture really loads through /media for the provider (not just a broken <img>).
  await expect.poll(() => proof.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(buyer.getByAltText('Bukti transfer', { exact: true })).toBeVisible();
  await expect.poll(() => buyer.getByAltText('Bukti transfer', { exact: true }).evaluate((img: HTMLImageElement) => img.naturalWidth > 0)).toBe(true);
  await provider.getByRole('button', { name: 'Tandai lunas' }).click();
  await toast(provider, 'Ditandai lunas');

  // 7 Deliver: ship everything ready from the order sheet with one tracking number, then delivered.
  await provider.goto('/trips');
  await provider.locator('li', { hasText: title }).getByRole('link', { name: 'Lembar order' }).click();
  await expect(provider.getByRole('link', { name: 'Klien Uji', exact: true })).toBeVisible();
  await provider.getByRole('button', { name: /Kirim semua \(1\)/ }).click();
  await provider.getByLabel('Nomor resi (opsional)').fill('JNE123');
  await provider.getByRole('button', { name: 'Tandai 1 dikirim' }).click();
  await toast(provider, '1 order dikirim');
  // The sheet downloads as an Excel file.
  const [download] = await Promise.all([provider.waitForEvent('download'), provider.getByRole('button', { name: 'Excel' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^order-.+\.xlsx$/);
  if (process.env.SHEET_COPY) await download.saveAs(process.env.SHEET_COPY);
  // The buyer confirms arrival themselves (the Barang flow uses the provider's tap instead).
  await buyer.reload();
  await expect(buyer.getByText('JNE123')).toBeVisible();
  await expect(buyer.getByText('Dalam perjalanan.')).toBeVisible();
  await buyer.getByRole('button', { name: 'Tandai sudah sampai' }).click();
  await buyer.getByRole('button', { name: 'Ya, sudah diterima' }).click();
  await toast(buyer, 'Order ditandai sampai');
  await expect(buyer.getByText('Sampai. Beri bintang untuk penyedia.')).toBeVisible();
  await expect(buyer.getByRole('button', { name: 'Tandai sudah sampai' })).toHaveCount(0);
  await provider.goto(orderUrl);
  await expect(provider.getByRole('button', { name: 'Tandai sampai' })).toHaveCount(0);

  await buyer.getByRole('radio', { name: '5 bintang' }).click();
  await buyer.getByRole('button', { name: 'Kirim rating' }).click();
  await toast(buyer, 'Rating terkirim');
  await expect(buyer.getByText('Terima kasih.')).toBeVisible();

  // The provider rates the buyer too (kept feature), and the listing shows the provider's stars.
  await provider.reload();
  await provider.getByRole('radio', { name: '4 bintang' }).click();
  await provider.getByRole('button', { name: 'Kirim rating' }).click();
  await toast(provider, 'Rating terkirim');
  await buyer.goto(`/t/${code}`);
  await buyer.waitForLoadState('networkidle');
  await expect(buyer.getByText('(1 rating)')).toBeVisible();
});

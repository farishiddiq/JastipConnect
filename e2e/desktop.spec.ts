import { expect, test, type Page } from '@playwright/test';
import { asDemo, newPage, PNG, resetDemo, toast } from './helpers';

/**
 * What the Day 0 flows do not touch, at desktop size: header, filters, reports, chat, cancelling, declining, editing a
 * trip and items, plans, profile and every admin section.
 */

async function adminPage(page: Page, tab: string) {
  await page.goto('/admin');
  await page.getByRole('tab', { name: tab, exact: true }).click();
}

test('Desktop header: navigation, mode switch, notifications, account menu, sign out', async ({ browser }) => {
  const page = await newPage(browser);
  await resetDemo(page);
  await asDemo(page, 'Ahmad Fauzi');
  const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
  const mode = page.getByRole('radiogroup', { name: 'Mode akun' });
  await expect(page.getByRole('navigation', { name: 'Menu bawah' })).toBeHidden();

  if ((await mode.getByRole('radio', { name: 'Provider' }).getAttribute('aria-checked')) === 'false') await mode.getByRole('radio', { name: 'Provider' }).click();
  await expect(mode.getByRole('radio', { name: 'Provider' })).toHaveAttribute('aria-checked', 'true');
  for (const [name, url] of [['Request', /\/orders/], ['Dashboard', /\/dashboard/], ['Trip saya', /\/trips/]] as const) {
    await nav.getByRole('link', { name }).click();
    await expect(page).toHaveURL(url);
  }
  await mode.getByRole('radio', { name: 'Klien' }).click();
  await expect(nav.getByRole('link', { name: 'Tersimpan' })).toBeVisible();
  for (const [name, url] of [['Jelajahi', /\/explore/], ['Order', /\/orders/], ['Tersimpan', /\/saved/]] as const) {
    await nav.getByRole('link', { name }).click();
    await expect(page).toHaveURL(url);
  }

  await page.getByRole('button', { name: /^Notifikasi/ }).click();
  await page.getByRole('button', { name: 'Tandai semua dibaca' }).click();
  await expect(page.getByRole('button', { name: 'Tandai semua dibaca' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Menu akun/ }).click();
  await page.getByRole('menuitem', { name: 'Profil' }).click();
  await expect(page).toHaveURL(/\/profile/);
  await page.getByRole('button', { name: /^Menu akun/ }).click();
  await page.getByRole('menuitem', { name: 'Keluar' }).click();
  await toast(page, 'Anda sudah keluar.');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Masuk' })).toBeVisible();
});

test('Desktop explore: search, kind, city and kg filters, empty state', async ({ browser }) => {
  const page = await newPage(browser);
  await resetDemo(page);
  await page.goto('/explore');
  await page.waitForLoadState('networkidle');
  const cards = page.getByRole('article');
  const all = await cards.count();
  expect(all).toBeGreaterThan(2);

  await page.getByRole('tab', { name: 'Barang' }).click();
  await expect(page).toHaveURL(/kind=barang/);
  await expect.poll(() => cards.count()).toBeLessThan(all);
  await expect(cards.filter({ hasText: 'Jastip Bagasi' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Semua' }).click();
  await expect(cards).toHaveCount(all);

  await page.getByRole('button', { name: /filter/i }).click();
  await page.getByLabel('Dari kota').fill('Riyadh');
  await page.getByLabel('Dari kota').blur();
  await expect(cards).toHaveCount(1);
  await page.getByLabel('Sisa minimal (kg)').fill('500');
  await page.getByLabel('Sisa minimal (kg)').blur();
  await expect(page.getByText('Tidak ada trip yang cocok')).toBeVisible();
  await page.getByRole('button', { name: 'Hapus filter' }).click();
  await expect(cards).toHaveCount(all);

  await page.locator('#explore-q').fill('Kurma');
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(cards).toHaveCount(1);
  await cards.first().getByRole('link').first().click();
  await expect(page).toHaveURL(/\/t\/JEDCGK01/);
});

test('Desktop client: share and report a trip, request signed in, chat, cancel', async ({ browser }) => {
  const page = await newPage(browser);
  await resetDemo(page);
  await asDemo(page, 'Aisyah');
  await page.goto('/t/RUHCGK01');
  await page.waitForLoadState('networkidle');

  await page.getByRole('button', { name: 'Bagikan' }).click();
  await expect(page.getByLabel('Link trip')).toHaveValue(/\/t\/RUHCGK01$/);
  await expect(page.getByRole('link', { name: 'Kirim ke WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
  await page.getByRole('button', { name: /Buat kartu gambar/ }).click();
  await expect(page.getByAltText('Pratinjau kartu trip')).toBeVisible();
  const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Unduh PNG' }).click()]);
  expect(png.suggestedFilename()).toBe('jastip-ruhcgk01.png');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.getByRole('button', { name: 'Laporkan' }).first().click();
  await page.getByRole('button', { name: 'Kirim laporan' }).click();
  await expect(page.getByText('Pilih alasan laporan.')).toBeVisible();
  await page.getByRole('dialog').getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Kirim laporan' }).click();
  await expect(page.getByText('Laporan terkirim')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Tutup' }).last().click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.getByRole('button', { name: 'Request titip' }).click();
  await page.getByLabel('Perkiraan berat (kg)').fill('1');
  await page.getByLabel(/^Makanan/).check();
  await page.getByLabel('Nama penerima').fill('Ibu Sari');
  await page.getByLabel('Nomor HP penerima').fill('081311112222');
  await page.getByLabel('Alamat penerima').fill('Jl. Melati 1, Jakarta');
  await page.getByRole('button', { name: 'Kirim request' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}/);

  await page.getByLabel('Tulis pesan').fill('Halo, bisa serah hari Jumat?');
  await page.locator('form').getByRole('button', { name: 'Kirim pesan' }).click();
  await expect(page.locator('li', { hasText: 'Halo, bisa serah hari Jumat?' })).toBeVisible();
  await page.getByRole('button', { name: 'Batalkan order' }).click();
  await page.getByRole('button', { name: 'Ya, batalkan' }).click();
  await toast(page, 'Order dibatalkan');
  await expect(page.getByRole('button', { name: 'Batalkan order' })).toHaveCount(0);
});

test('Desktop provider: decline a request, edit a trip, edit, add and remove items, buy a plan', async ({ browser }) => {
  const page = await newPage(browser);
  await resetDemo(page);
  await asDemo(page, 'Ahmad Fauzi');
  await page.goto('/orders?as=provider');
  await page.waitForLoadState('networkidle');
  await page.locator('main a[href^="/orders/"]', { hasText: 'Budi Santoso' }).first().click();
  await page.getByRole('button', { name: 'Tolak', exact: true }).click();
  await page.getByLabel(/^Alasan/).fill('Koper sudah penuh.');
  await page.getByRole('button', { name: 'Tolak request' }).click();
  await toast(page, 'Request ditolak');

  await page.goto('/trips');
  await page.locator('li', { hasText: 'Bagasi kosong 20 kg' }).getByRole('link', { name: 'Ubah' }).click();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Judul').fill('Bagasi Riyadh diubah');
  for (let i = 0; i < 4 && (await page.getByRole('button', { name: 'Lanjut' }).count()); i++) await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByLabel(/daftar barang terlarang/).check();
  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await toast(page, 'Perubahan tersimpan');
  await page.goto('/t/RUHCGK01');
  await expect(page.getByRole('heading', { name: 'Bagasi Riyadh diubah' })).toBeVisible();

  await asDemo(page, 'Nadia Rahma');
  await page.goto('/trips');
  await page.locator('li', { hasText: 'Kurma dan cokelat dari Jeddah' }).getByRole('link', { name: /barang/i }).first().click();
  await expect(page).toHaveURL(/\/items/);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Ubah Sajadah tebal Turki' }).click();
  await page.locator('#edit-price').fill('75');
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await toast(page, 'Barang diperbarui.');
  await expect(page.locator('li', { hasText: 'Sajadah tebal Turki' })).toContainText('75 SAR');

  await page.getByRole('tab', { name: 'Banyak sekaligus' }).or(page.getByRole('radio', { name: 'Banyak sekaligus' })).first().click();
  await page.locator('main input[type=file][accept*="image"]').first().setInputFiles(PNG);
  await page.getByLabel(/^Harga/).fill('12');
  await page.getByLabel(/^Nama barang/).fill('Parfum uji');
  await page.getByLabel(/^Kategori/).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Simpan 1 barang' }).click();
  await toast(page, '1 barang sudah tampil di halaman trip.');
  const added = page.locator('li', { hasText: 'Parfum uji' });
  await expect(added).toBeVisible();
  await added.getByRole('button', { name: 'Hapus Parfum uji' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /hapus/i }).last().click();
  await toast(page, 'Barang dihapus dari halaman trip.');
  await expect(added).toHaveCount(0);

  await page.goto('/harga');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Pilih Slot listing' }).click();
  await page.getByRole('button', { name: /\(simulasi\)$/ }).click();
  await expect(page.getByText('1 slot listing ditambahkan.')).toBeVisible();
});

test('Desktop profile and brand form', async ({ browser }) => {
  const page = await newPage(browser);
  await resetDemo(page);
  await asDemo(page, 'Aisyah');
  await page.goto('/profile');
  await page.waitForLoadState('networkidle');
  await page.locator('#pf-city').fill('Bogor');
  await page.getByRole('button', { name: 'Simpan profil' }).click();
  await toast(page, 'Profil disimpan.');
  await page.reload();
  await expect(page.locator('#pf-city')).toHaveValue('Bogor');
  await page.locator('#pf-email').fill(`baru${Date.now()}@contoh.id`);
  await page.getByRole('button', { name: 'Ganti email' }).click();
  await toast(page, 'Link konfirmasi dikirim ke email baru.');
  await expect(page.getByRole('button', { name: 'Hapus akun' })).toBeDisabled();
  await page.locator('#del-word').fill('HAPUS');
  await expect(page.getByRole('button', { name: 'Hapus akun' })).toBeEnabled();

  await page.goto('/harga');
  await page.waitForLoadState('networkidle');
  await page.locator('#pl-name').fill('Rina');
  await page.locator('#pl-company').fill('Kurma Uji');
  await page.locator('#pl-contact').fill('rina@contoh.id');
  await page.getByRole('button', { name: 'Ajukan kerja sama' }).click();
  await expect(page.getByText('Pengajuan terkirim')).toBeVisible();
});

test('Desktop admin: reports, users, tickets, texts, settings, categories, leads, numbers, log', async ({ browser }) => {
  // Actions that need a reason ask for it with a browser prompt, so this page answers with one.
  const page = await (await browser.newContext()).newPage();
  page.on('dialog', (d) => d.accept('Alasan uji'));
  await resetDemo(page);
  await asDemo(page, 'Admin Demo');

  await adminPage(page, 'Laporan');
  await page.getByRole('button', { name: 'Hapus listing' }).first().click();
  await toast(page, 'Listing dihapus.');
  await page.getByRole('button', { name: 'Pulihkan listing' }).first().click();
  await toast(page, 'Listing dipulihkan.');
  const open = await page.getByRole('button', { name: 'Tandai selesai' }).count();
  await page.getByRole('button', { name: 'Tandai selesai' }).first().click();
  await expect(page.getByRole('button', { name: 'Tandai selesai' })).toHaveCount(open - 1);

  await adminPage(page, 'Pengguna');
  await page.locator('#admin-user-q').fill('Hendra');
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Blokir', exact: true }).click();
  await toast(page, 'Akun diblokir.');
  await expect(page.locator('tbody tr')).toContainText('Alasan uji');
  await page.getByRole('button', { name: 'Buka blokir' }).click();
  await toast(page, 'Blokir dibuka.');

  await adminPage(page, 'Tiket');
  const ticket = page.locator('tbody tr', { hasText: 'Menunggu' }).first();
  await expect(ticket).toBeVisible();
  const title = (await ticket.locator('td').first().locator('a, span, p').first().textContent())!;
  await ticket.getByRole('button', { name: 'Setujui' }).click();
  await expect(page.locator('tbody tr', { hasText: title })).toContainText('Disetujui');

  await adminPage(page, 'Teks');
  await page.locator('#text-key').selectOption('report_thanks');
  await page.locator('#text-body').fill('Terima kasih, laporan uji diterima.');
  await page.getByRole('button', { name: /^Simpan/ }).click();
  await toast(page, 'Versi baru disimpan.');

  await adminPage(page, 'Pengaturan');
  await page.locator('#set-holdHours').fill('30');
  await page.locator('form', { has: page.locator('#set-holdHours') }).getByRole('button', { name: 'Simpan' }).click();
  await toast(page, 'Pengaturan disimpan.');
  await page.locator('#rate-lead-max').fill('6');
  await page.getByRole('button', { name: 'Simpan batas' }).click();
  await page.getByLabel('Subkategori 1 dari Hobi').fill('Mainan uji');
  await page.getByRole('button', { name: /^Simpan (daftar|kategori)/ }).click();
  await toast(page, 'Daftar kategori disimpan.');
  await page.reload();
  await adminPage(page, 'Pengaturan');
  await expect(page.locator('#set-holdHours')).toHaveValue('30');
  await expect(page.locator('#rate-lead-max')).toHaveValue('6');
  await expect(page.getByLabel('Subkategori 1 dari Hobi')).toHaveValue('Mainan uji');

  await adminPage(page, 'Kerja sama');
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await adminPage(page, 'Angka');
  await expect(page.getByText('Kejadian per hari (30 hari)')).toBeVisible();
  await adminPage(page, 'Log');
  await expect(page.locator('tbody tr').first()).toBeVisible();
});

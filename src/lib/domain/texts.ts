/**
 * Wording the product owner supplies and edits (backlog 1.3, 2.4, 2.5, 4.1, 4.6, 4.9, 4.12). Stored, versioned, in
 * the `texts` table; these are the starting texts, used while a key has no saved version yet (version 0).
 * Plain text: blank lines separate paragraphs, lines starting with "- " are list items, a line ending with ":" right
 * before a list or a short line on its own may be shown as a heading. Never rendered as HTML.
 *
 * The legal texts below are drafts written to meet the backlog bullets; Pak Saleh supplies and confirms the final
 * wording (backlog 1.3: "The product owner supplies the legal wording").
 */
export const TEXT_KEYS = [
  'terms',
  'privacy',
  'safety_guide',
  'safety_reminder',
  'prohibited_items',
  'customs_warning',
  'payment_note_provider',
  'payment_note_buyer',
  'no_money_handled',
  'report_thanks',
  'free_limit',
  'how_it_works',
  'barang_not_reserved',
] as const;
export type TextKey = (typeof TEXT_KEYS)[number];

/** What each text is for, shown in the admin editor. */
export const TEXT_LABELS: Record<TextKey, string> = {
  terms: 'Syarat & Ketentuan (/syarat). Menyimpan versi baru meminta semua pengguna menyetujui ulang.',
  privacy: 'Kebijakan Privasi (/privasi)',
  safety_guide: 'Panduan aman (/safety)',
  safety_reminder: 'Pengingat satu baris di listing dan layar request, dengan link ke panduan aman',
  prohibited_items: 'Daftar barang terlarang (form trip dan listing)',
  customs_warning: 'Peringatan bea cukai & karantina (Makanan, Rempah, Elektronik)',
  payment_note_provider: 'Catatan pembayaran di layar penyedia',
  payment_note_buyer: 'Catatan pembayaran di layar klien',
  no_money_handled: 'Pernyataan bahwa aplikasi tidak memegang uang',
  report_thanks: 'Pesan setelah mengirim laporan',
  free_limit: 'Pesan batas akun gratis',
  how_it_works: 'Cara kerja tiga langkah di samping tombol Request',
  barang_not_reserved: 'Catatan bahwa request Barang bukan reservasi stok',
};

/** Texts shown as a whole page, with their version and date. */
export const PAGE_TEXTS = ['terms', 'privacy', 'safety_guide'] as const satisfies readonly TextKey[];

const DRAFT = 'DRAFT — wording to be confirmed by Pak Saleh';

export const DEFAULT_TEXTS: Record<TextKey, string> = {
  terms: `${DRAFT}

Syarat dan Ketentuan JastipConnect

Dengan membuat akun, mengirim request, atau memasang trip di JastipConnect ("Aplikasi"), Anda menyetujui ketentuan ini. Bacalah dengan teliti.

1. JastipConnect adalah platform pasif

- JastipConnect hanya mempertemukan penyedia (traveler yang menawarkan bagasi atau jasa belanja) dengan klien (pembeli atau penitip).
- JastipConnect bukan pihak dalam perjanjian apa pun antara penyedia dan klien. Setiap kesepakatan titip, beli, atau kirim dibuat langsung oleh penyedia dan klien.
- JastipConnect tidak memegang, menerima, menahan, atau menyalurkan uang. Pembayaran dilakukan langsung antara klien dan penyedia; Aplikasi hanya mencatat status yang diisi pengguna.
- JastipConnect bukan pengangkut, kurir, ekspedisi, atau perusahaan asuransi. Kami tidak membawa, menyimpan, membeli, atau mengirim barang apa pun, dan tidak mengasuransikan barang.

2. Listing tidak diperiksa

- JastipConnect tidak memeriksa listing, trip, atau barang sebelum tayang.
- Kami tidak menjamin bahwa barang sesuai deskripsinya, bahwa barang sampai, atau bahwa barang sampai tanpa kerusakan.
- Label seperti "Nomor terverifikasi", "Tiket terverifikasi", rating, dan skor kepercayaan hanyalah sinyal bantu, bukan jaminan atas orang, trip, atau barang.

3. Sengketa dan tanggung jawab

- JastipConnect tidak menyelesaikan sengketa, tidak mengembalikan uang, dan tidak menjamin hasil transaksi apa pun.
- Penyedia dan klien bertanggung jawab penuh atas tindakan mereka sendiri.
- Penyedia dan klien wajib memastikan bahwa barang yang mereka bawa, titipkan, atau pesan sah menurut hukum dan aturan maskapai, bea cukai, dan karantina di negara asal, transit, dan tujuan.
- Penyedia wajib memeriksa isi dan berat setiap titipan sebelum menerimanya, dan menolak barang terlarang atau yang isinya tidak diketahui.

4. Akun

- Anda harus berusia minimal 18 tahun. Satu orang satu akun; satu nomor telepon hanya untuk satu akun.
- Data yang Anda isi harus benar. Penyedia wajib memverifikasi nomor WhatsApp, menyetujui ketentuan ini, dan mengisi rekening pembayaran sebelum memasang trip.
- Perubahan rekening pembayaran baru berlaku setelah masa tunggu dan selalu diberitahukan ke email dan nomor Anda.

5. Pelanggaran dan laporan

- JastipConnect dapat menghapus listing dan menangguhkan atau memblokir akun yang melanggar ketentuan ini, tanpa pemberitahuan lebih dulu.
- Pengguna diminta melaporkan masalah, listing mencurigakan, atau perilaku tidak jujur lewat tombol Laporkan di Aplikasi.
- Kami mencatat setiap laporan, tetapi tidak dapat mengembalikan uang atau menyelesaikan sengketa.

6. Layanan berbayar

- Layanan berbayar (Featured trip, slot listing, Jastiper Pro, Promoted) hanya tersedia bila diumumkan di halaman Harga. Layanan ini tidak mengubah bagian 1 sampai 5.

7. Perubahan

- Kami dapat mengubah ketentuan ini. Versi baru harus Anda setujui sebelum melanjutkan memakai fitur penyedia.

Ketentuan ini tunduk pada hukum Republik Indonesia.`,

  privacy: `${DRAFT}

Kebijakan Privasi JastipConnect

Kebijakan ini menjelaskan data apa yang kami kumpulkan, untuk apa, dan hak Anda, mengacu pada Undang-Undang Pelindungan Data Pribadi (UU No. 27 Tahun 2022).

Data yang kami simpan:
- Akun: nama, email, nomor telepon atau WhatsApp, kota, bio, dan foto profil (opsional).
- Penyedia: nomor WhatsApp terverifikasi, rekening pembayaran (bank, nama, nomor rekening), bukti tiket bila diunggah.
- Order: isi request, data penerima (nama, telepon, alamat), catatan serah terima, foto, status dan bukti pembayaran, rating, chat, dan laporan.
- Teknis: cookie sesi untuk tetap masuk, dan catatan keamanan (misalnya batas percobaan masuk).

Untuk apa:
- Menjalankan layanan: masuk, mempertemukan penyedia dan klien, mencatat order, mengirim notifikasi.
- Keamanan: verifikasi nomor, pembatasan percobaan, moderasi laporan, dan mencegah penipuan.
- Angka penggunaan dicatat tanpa data pribadi (hanya jenis kejadian, trip, dan tanggal).

Siapa yang melihat data Anda:
- Publik: nama, kota, foto profil, bio, listing, rating, dan label. Email, nomor telepon, alamat, dan rekening tidak pernah tampil di halaman publik.
- Lawan transaksi: data yang diperlukan untuk order itu. Rekening penyedia hanya tampil ke klien pada request yang sudah diterima.
- Admin: data yang diperlukan untuk memeriksa laporan.
- Penyedia layanan kami (hosting, email, WhatsApp/SMS) hanya untuk mengirim layanan.

Hak Anda:
- Melihat dan mengubah data di halaman Profil.
- Menghapus akun. Penghapusan ditolak selama masih ada order yang berjalan. Setelah dihapus, data pribadi Anda dihapus; catatan order tetap disimpan tanpa data pribadi Anda untuk catatan pihak lain.

Kontak: [email resmi untuk privasi].`,

  safety_guide: `${DRAFT}

Panduan aman bertransaksi

Yang perlu Anda tahu:
- JastipConnect tidak memeriksa listing.
- JastipConnect tidak memegang uang. Pembayaran langsung antara klien dan penyedia.
- JastipConnect tidak dapat mengembalikan uang atau menyelesaikan sengketa.

Penipuan yang sering terjadi:
- Bukti transfer palsu atau hasil edit.
- Link pembayaran yang dikirim seseorang lewat chat, WhatsApp, atau email.
- Situs rekening bersama (escrow) atau situs kurir palsu.
- Permintaan membayar atau dibayar ke rekening yang berbeda dari yang tertera di order.
- Desakan untuk segera transfer atau segera mengirim barang.

Tips untuk penyedia:
- Serahkan atau kirim barang hanya setelah uangnya benar-benar masuk ke rekening bank Anda. Cek di aplikasi bank, jangan hanya percaya bukti transfer.
- Periksa berat dan isi setiap titipan sebelum menerimanya. Tolak paket tertutup yang isinya tidak Anda ketahui.

Tips untuk klien:
- Bayar hanya ke rekening yang tertera di order Anda di aplikasi.
- Simpan semua percakapan, foto, dan bukti di catatan order.

Jika terjadi masalah:
- Laporkan di aplikasi lewat tombol Laporkan pada listing, profil, atau order.
- Hubungi bank Anda secepatnya untuk meminta pemblokiran transaksi.
- Laporkan ke polisi atau ke [layanan pelaporan penipuan nasional].`,

  safety_reminder: 'JastipConnect tidak memeriksa listing dan tidak memegang uang. Baca panduan aman sebelum bertransaksi.',

  prohibited_items: `Dilarang dibawa atau dititipkan (daftar umum Saudi Arabia ↔ Indonesia, tidak lengkap):
- Narkotika, psikotropika, dan obat keras tanpa resep.
- Senjata, amunisi, bahan peledak, petasan, bahan mudah terbakar, dan gas bertekanan.
- Baterai lithium lepas atau power bank di bagasi tercatat.
- Uang tunai titipan, emas, perhiasan bernilai tinggi, dan dokumen berharga milik orang lain.
- Minuman beralkohol dan produk babi (dilarang masuk Saudi Arabia).
- Barang palsu, hasil curian, atau melanggar hak cipta.
- Daging segar, susu segar, telur, tanaman, benih, tanah, dan hewan hidup tanpa izin karantina.
- Barang untuk dijual dalam jumlah melebihi batas barang bawaan pribadi tanpa izin bea cukai.
- Paket tertutup yang isinya tidak diketahui pembawa.
- Barang lain yang dilarang maskapai atau hukum di negara asal, transit, atau tujuan.`,

  customs_warning:
    'Makanan, rempah, dan elektronik bisa dikenai aturan bea cukai dan karantina di negara tujuan (izin, batas jumlah, pajak, atau larangan). Pastikan barang boleh dibawa sebelum memesan atau menerima titipan. Baca panduan aman.',

  payment_note_provider: 'Tandai lunas hanya jika uang sudah masuk ke rekening bank Anda.',
  payment_note_buyer:
    'Bayar hanya ke rekening yang tertera di order ini. Jangan bayar lewat link yang dikirim ke Anda. JastipConnect tidak pernah meminta Anda membayar ke tempat lain.',
  no_money_handled: 'JastipConnect tidak memproses atau memegang uang. Pembayaran langsung antara klien dan penyedia; aplikasi hanya mencatat.',
  report_thanks:
    'Terima kasih. Kami mencatat setiap laporan dan dapat menghapus listing atau memblokir akun. Kami tidak dapat mengembalikan uang atau menyelesaikan sengketa.',
  free_limit: 'Akun gratis dapat memiliki 1 trip aktif.',
  how_it_works: '1 Request\n2 Penyedia menerima\n3 Serahkan barang dan bayar',
  barang_not_reserved: 'Request bukan pemesanan stok. Penyedia akan membeli barang setelah menerima request Anda.',
};

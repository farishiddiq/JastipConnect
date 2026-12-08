/**
 * Wording the product owner supplies and edits (backlog 1.3, 2.4, 2.5, 4.1, 4.6, 4.9, 4.12). Stored, versioned, in
 * the `texts` table; these are the starting texts, seeded when a key has no row yet. Plain text: blank lines
 * separate paragraphs, lines starting with "- " are list items. Never rendered as HTML.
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

export const DEFAULT_TEXTS: Record<TextKey, string> = {
  terms: 'DRAFT: wording to be supplied by the product owner (backlog 1.3).',
  privacy: 'DRAFT: wording to be supplied by the product owner (backlog 1.3).',
  safety_guide: 'DRAFT: wording to be supplied by the product owner (backlog 2.5).',
  safety_reminder: 'JastipConnect tidak memegang uang dan tidak memeriksa listing. Baca panduan aman sebelum bertransaksi.',
  prohibited_items: 'DRAFT: prohibited-items list to be supplied by the product owner (backlog 2.4).',
  customs_warning:
    'Barang kategori ini bisa dikenai aturan bea cukai dan karantina di negara tujuan. Pastikan barang boleh dibawa sebelum memesan.',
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

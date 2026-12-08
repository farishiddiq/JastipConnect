/**
 * The category list (backlog 2.2). This is only the starting list: the live list is the `categories` setting
 * (src/backend/settings.ts), which the admin can change, so screens must read it from there, never from here.
 * Keys are stable ids stored on items and orders; labels may change.
 */
export type Category = { key: string; label: string; customsWarning: boolean; subcategories: { key: string; label: string }[] };

/** Subcategories as [backlog name, Indonesian label]: the key comes from the backlog's English name and never changes. */
const sub = (keyPrefix: string, pairs: [string, string][]) => [
  ...pairs.map(([name, label]) => ({ key: `${keyPrefix}.${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`, label })),
  { key: `${keyPrefix}.lainnya`, label: 'Lainnya' },
];

export const DEFAULT_CATEGORIES: Category[] = [
  {
    key: 'elektronik',
    label: 'Elektronik',
    customsWarning: true,
    subcategories: sub('elektronik', [
      ['Phones and accessories', 'Ponsel dan aksesori'],
      ['Laptops and computers', 'Laptop dan komputer'],
      ['Audio and headphones', 'Audio dan headphone'],
      ['Cameras', 'Kamera'],
      ['Consoles and gaming devices', 'Konsol dan perangkat gaming'],
      ['Home electronics', 'Elektronik rumah tangga'],
    ]),
  },
  {
    key: 'hobi',
    label: 'Hobi',
    customsWarning: false,
    subcategories: sub('hobi', [
      ['Toys and action figures', 'Mainan dan action figure'],
      ['Books and comics', 'Buku dan komik'],
      ['Musical instruments', 'Alat musik'],
      ['Sports and outdoor', 'Olahraga dan outdoor'],
      ['Arts and crafts', 'Seni dan kerajinan'],
    ]),
  },
  {
    key: 'barang',
    label: 'Barang',
    customsWarning: false,
    subcategories: sub('barang', [
      ['Shoes', 'Sepatu'],
      ['Clothing', 'Pakaian'],
      ['Bags and wallets', 'Tas dan dompet'],
      ['Watches and jewellery', 'Jam tangan dan perhiasan'],
      ['Collectible cards and rare items', 'Kartu koleksi dan barang langka'],
      ['Cosmetics and perfume', 'Kosmetik dan parfum'],
      ['Home supplies', 'Perlengkapan rumah'],
      ['Worship supplies', 'Perlengkapan ibadah'],
      ["Baby and children's supplies", 'Perlengkapan bayi dan anak'],
    ]),
  },
  {
    key: 'makanan',
    label: 'Makanan',
    customsWarning: true,
    subcategories: sub('makanan', [
      ['Chocolate and sweets', 'Cokelat dan permen'],
      ['Snacks', 'Camilan'],
      ['Dates and dried fruit', 'Kurma dan buah kering'],
      ['Drinks', 'Minuman'],
      ['Milk and dairy', 'Susu dan olahannya'],
    ]),
  },
  {
    key: 'rempah',
    label: 'Rempah',
    customsWarning: true,
    subcategories: sub('rempah', [
      ['Whole spices', 'Rempah utuh'],
      ['Ground spices', 'Rempah bubuk'],
      ['Spice blends', 'Bumbu racikan'],
      ['Herbs and oils', 'Herba dan minyak'],
    ]),
  },
];

/** Where items from before the category list go until edited (backlog 2.2). */
export const FALLBACK = { category: 'barang', subcategory: 'barang.lainnya' } as const;

export function findCategory(list: Category[], key: string) {
  return list.find((c) => c.key === key);
}

export function isValidPair(list: Category[], category: string, subcategory: string) {
  return !!findCategory(list, category)?.subcategories.some((s) => s.key === subcategory);
}

export function needsCustomsWarning(list: Category[], key: string) {
  return !!findCategory(list, key)?.customsWarning;
}

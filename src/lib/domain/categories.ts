/**
 * The category list (backlog 2.2). This is only the starting list: the live list is the `categories` setting
 * (src/backend/settings.ts), which the admin can change, so screens must read it from there, never from here.
 * Keys are stable ids stored on items and orders; labels may change.
 */
export type Category = { key: string; label: string; customsWarning: boolean; subcategories: { key: string; label: string }[] };

const sub = (keyPrefix: string, labels: string[]) =>
  [...labels, 'Lainnya'].map((label) => ({
    key: `${keyPrefix}.${label === 'Lainnya' ? 'lainnya' : label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
    label,
  }));

export const DEFAULT_CATEGORIES: Category[] = [
  {
    key: 'elektronik',
    label: 'Elektronik',
    customsWarning: true,
    subcategories: sub('elektronik', [
      'Phones and accessories',
      'Laptops and computers',
      'Audio and headphones',
      'Cameras',
      'Consoles and gaming devices',
      'Home electronics',
    ]),
  },
  {
    key: 'hobi',
    label: 'Hobi',
    customsWarning: false,
    subcategories: sub('hobi', ['Toys and action figures', 'Books and comics', 'Musical instruments', 'Sports and outdoor', 'Arts and crafts']),
  },
  {
    key: 'barang',
    label: 'Barang',
    customsWarning: false,
    subcategories: sub('barang', [
      'Shoes',
      'Clothing',
      'Bags and wallets',
      'Watches and jewellery',
      'Collectible cards and rare items',
      'Cosmetics and perfume',
      'Home supplies',
      'Worship supplies',
      "Baby and children's supplies",
    ]),
  },
  {
    key: 'makanan',
    label: 'Makanan',
    customsWarning: true,
    subcategories: sub('makanan', ['Chocolate and sweets', 'Snacks', 'Dates and dried fruit', 'Drinks', 'Milk and dairy']),
  },
  {
    key: 'rempah',
    label: 'Rempah',
    customsWarning: true,
    subcategories: sub('rempah', ['Whole spices', 'Ground spices', 'Spice blends', 'Herbs and oils']),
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

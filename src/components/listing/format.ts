/** Display helpers for trips and orders (Indonesian locale). Pure: no data access. */
export type Currency = 'IDR' | 'SAR' | 'AUD';
export type CountryCode = 'SA' | 'ID' | 'AU';

const LOCALE = 'id-ID';

export const COUNTRIES: { code: CountryCode; name: string; cities: string[] }[] = [
  { code: 'SA', name: 'Arab Saudi', cities: ['Riyadh', 'Jeddah', 'Makkah', 'Madinah', 'Dammam', 'Khobar', 'Taif'] },
  { code: 'ID', name: 'Indonesia', cities: ['Jakarta', 'Surabaya', 'Bandung', 'Medan', 'Makassar', 'Yogyakarta', 'Semarang', 'Mataram', 'Banda Aceh'] },
  { code: 'AU', name: 'Australia', cities: ['Sydney', 'Melbourne', 'Perth', 'Brisbane', 'Adelaide', 'Canberra'] },
];
export const CURRENCIES: Currency[] = ['SAR', 'IDR', 'AUD'];

export const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;

const CITY_CODES: Record<string, string> = {
  riyadh: 'RUH', jeddah: 'JED', makkah: 'MKK', madinah: 'MED', dammam: 'DMM', khobar: 'KHB', taif: 'TIF',
  jakarta: 'CGK', surabaya: 'SUB', bandung: 'BDO', medan: 'KNO', makassar: 'UPG', yogyakarta: 'YIA',
  semarang: 'SRG', mataram: 'LOP', 'banda aceh': 'BTJ',
  sydney: 'SYD', melbourne: 'MEL', perth: 'PER', brisbane: 'BNE', adelaide: 'ADL', canberra: 'CBR',
};
/** Airport code for short route labels; unknown cities fall back to three letters. */
export const cityCode = (city: string) => CITY_CODES[city.trim().toLowerCase()] ?? city.trim().slice(0, 3).toUpperCase();

export function formatMoney(amount: number | null | undefined, currency: string): string {
  if (amount == null) return '-';
  const fmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: currency === 'IDR' ? 0 : 2 });
  return currency === 'IDR' ? `Rp${fmt.format(amount)}` : `${fmt.format(amount)} ${currency}`;
}

export const formatKg = (kg: number | null | undefined) => (kg == null ? '-' : `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(kg)} kg`);

/** A calendar day (YYYY-MM-DD), read as a local date so it never shifts by a day. */
const parseDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const formatDate = (key: string) => parseDay(key).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
export const formatDateShort = (key: string) => parseDay(key).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
export const formatDateTime = (at: Date | string) =>
  new Date(at).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function daysUntil(key: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseDay(key).getTime() - today.getTime()) / 86_400_000);
}
export function formatCountdown(key: string): string {
  const d = daysUntil(key);
  if (d < 0) return `${Math.abs(d)} hari lalu`;
  if (d === 0) return 'hari ini';
  if (d === 1) return 'besok';
  return `${d} hari lagi`;
}

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const CITY_IMAGES = ['riyadh', 'jeddah', 'madinah', 'makkah', 'jakarta', 'surabaya', 'bandung', 'makassar'];
/** Our photo of a city, if there is one. */
export function cityPhoto(city: string): string | undefined {
  const k = city.trim().toLowerCase();
  return CITY_IMAGES.includes(k) ? `/images/${k}.webp` : undefined;
}
type Goods = { category: string; subcategory: string; imageUrl?: string | null };

/** Category photos (keys from src/lib/domain/categories.ts), for goods without a photo of their own. */
const CATEGORY_PHOTOS: Record<string, string> = {
  'makanan.dates_and_dried_fruit': 'kurma',
  'makanan.chocolate_and_sweets': 'cokelat',
  'barang.clothing': 'fashion',
  'barang.cosmetics_and_perfume': 'wewangian',
  'barang.worship_supplies': 'ibadah',
  rempah: 'bumbu',
};
export function goodsPhoto(i: Goods): string | undefined {
  const name = CATEGORY_PHOTOS[i.subcategory] ?? CATEGORY_PHOTOS[i.category];
  return name && `/images/${name}.webp`;
}
/** Category photos of a trip's goods, most of the goods first: two kinds of dates and a prayer rug show dates. */
export function goodsPhotos(items: Goods[]): string[] {
  const all = items.map(goodsPhoto).filter((p): p is string => !!p);
  const times = (p: string) => all.filter((x) => x === p).length;
  return [...all].sort((a, b) => times(b) - times(a));
}

/** Cover: the provider's photo, else the goods of a Barang trip, else the origin or destination city, else a photo for the kind. */
export function coverFor(t: { coverUrl: string | null; kind: string; origin: { city: string }; destination: { city: string }; items?: Goods[] }): string {
  const goods = t.kind === 'barang' ? (t.items ?? []) : [];
  return (
    t.coverUrl ??
    goods.find((i) => i.imageUrl)?.imageUrl ??
    goodsPhotos(goods)[0] ??
    cityPhoto(t.origin.city) ??
    cityPhoto(t.destination.city) ??
    (t.kind === 'bagasi' ? '/images/luggage.webp' : '/images/shopping.webp')
  );
}

export const KIND_LABEL = { bagasi: 'Jastip Bagasi', barang: 'Jastip Barang' } as const;
export const TRIP_STATUS_LABEL = { draft: 'Draf', open: 'Buka', closed: 'Ditutup', completed: 'Selesai' } as const;

/** Digits of a phone number for a wa.me link. */
export const waDigits = (phone: string) => phone.replace(/\D/g, '');

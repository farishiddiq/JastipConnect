import { describe, expect, it } from 'vitest';
import type { PublicTrip } from '@/backend/views';
import { heroWindows } from './heroWindows';

const trip = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, kind: 'bagasi', coverUrl: null, origin: { city: 'Riyadh' }, destination: { city: 'Jakarta' }, kg: { left: 5 }, items: [], ...over }) as unknown as PublicTrip;
const item = (over: Record<string, unknown> = {}) => ({ category: 'makanan', subcategory: 'makanan.dates_and_dried_fruit', imageUrl: null, left: 3, ...over });
const ids = (w: ReturnType<typeof heroWindows>) => w.map((x) => (x.type === 'trip' ? x.trip.id : x.type));

describe('heroWindows', () => {
  it('takes turns between the two kinds and fills empty seats with the offer and sky', () => {
    const list = [trip('a'), trip('b'), trip('c', { kind: 'barang', kg: null, items: [item()] })];
    expect(ids(heroWindows(list))).toEqual(['c', 'a', 'b', 'offer', 'sky']);
    expect(ids(heroWindows([]))).toEqual(['offer', 'sky', 'sky', 'sky', 'sky']);
  });

  it('leaves out trips with no kg left and trips whose items are gone or missing', () => {
    const list = [
      trip('full', { kg: { left: 0 } }),
      trip('sold', { kind: 'barang', kg: null, items: [item({ left: 0 })] }),
      trip('empty', { kind: 'barang', kg: null }),
      trip('unlimited', { kind: 'barang', kg: null, items: [item({ left: null })] }),
    ];
    expect(ids(heroWindows(list, 2))).toEqual(['unlimited', 'offer']);
  });

  it('shows what a Barang trip mostly sells, or the market when no photo fits', () => {
    const rug = item({ category: 'barang', subcategory: 'barang.worship_supplies' });
    const shop = (id: string, items: unknown[]) => trip(id, { kind: 'barang', kg: null, origin: { city: 'Perth' }, destination: { city: 'Medan' }, items });
    const images = heroWindows([shop('a', [rug, item(), item()]), shop('b', [item({ subcategory: 'makanan.snacks' })])], 2).map((w) => w.type === 'trip' && w.image);
    expect(images).toEqual(['/images/kurma.webp', '/images/shopping.webp']);
  });

  it("prefers the provider's photo and avoids showing the same photo twice", () => {
    const images = heroWindows([trip('a', { coverUrl: '/media/x' }), trip('b'), trip('c'), trip('d'), trip('e')], 5).map((w) => w.type === 'trip' && w.image);
    expect(images).toEqual(['/media/x', '/images/riyadh.webp', '/images/jakarta.webp', '/images/hero.webp', '/images/luggage.webp']);
  });
});

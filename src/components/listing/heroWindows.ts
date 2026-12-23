import type { PublicTrip } from '@/backend/views';
import { cityPhoto, goodsPhotos } from '@/components/listing/format';

/** What one cabin window of the landing hero shows. With seats to spare, one invites providers and the rest show sky. */
export type HeroWindow = { type: 'trip'; trip: PublicTrip; image: string } | { type: 'offer' } | { type: 'sky' };

export const HERO_WINDOWS = 5;
export const SKY = '/images/hero.webp';

/** Photos that fit the trip, best first: its own, then its goods or its cities. */
function photosFor(trip: PublicTrip): string[] {
  const own = [trip.coverUrl, ...trip.items.map((i) => i.imageUrl)];
  const cities = [cityPhoto(trip.origin.city), cityPhoto(trip.destination.city)];
  return [...own, ...goodsPhotos(trip.items), ...cities, ...(trip.kind === 'bagasi' ? [SKY, '/images/luggage.webp'] : ['/images/shopping.webp'])].filter((p): p is string => !!p);
}

/** Trips a client can still order from, Barang and Bagasi taking turns, each with a photo no other window uses if it has one. */
export function heroWindows(trips: PublicTrip[], count = HERO_WINDOWS): HeroWindow[] {
  const open = trips.filter((t) => (t.kind === 'bagasi' ? (t.kg?.left ?? 0) > 0 : t.items.some((i) => i.left !== 0)));
  const queues = [open.filter((t) => t.kind === 'barang'), open.filter((t) => t.kind === 'bagasi')];
  const picked: PublicTrip[] = [];
  for (let turn = 0; picked.length < count && (queues[0].length || queues[1].length); turn++) {
    const next = queues[turn % 2].shift();
    if (next) picked.push(next);
  }
  const used = new Set<string>();
  const windows: HeroWindow[] = picked.map((trip) => {
    const photos = photosFor(trip);
    const image = photos.find((p) => !used.has(p)) ?? photos[0];
    used.add(image);
    return { type: 'trip', trip, image };
  });
  if (windows.length < count) windows.push({ type: 'offer' });
  while (windows.length < count) windows.push({ type: 'sky' });
  return windows;
}

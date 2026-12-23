import * as React from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, Search } from 'lucide-react';
import type { PublicTrip } from '@/backend/views';
import { formatDateShort, formatMoney, KIND_LABEL } from '@/components/listing/format';
import { heroWindows, SKY, type HeroWindow } from '@/components/listing/heroWindows';
import { Button } from '@/components/ui/button';
import './hero-cabin.css';

/** How far down each shade stays, so the row looks lived in. */
const LIPS = ['9%', '15%', '7%', '19%', '10%'];
const SKY_LIPS = ['44%', '62%', '36%', '56%', '48%'];

/**
 * Landing hero: the wall of a plane cabin. Every window is a trip a client can order from now; the shades are down
 * while the trips load and slide up one by one when they arrive. `heading` is h2 when something else heads the page.
 */
export function HeroCabin({ trips, loading, heading: Heading = 'h1' }: { trips: PublicTrip[]; loading: boolean; heading?: 'h1' | 'h2' }) {
  const windows = heroWindows(trips);
  // Open after the first paint, so trips that are already cached still get the shades.
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!loading) setOpen(true);
  }, [loading]);

  return (
    <section className="overflow-hidden bg-teal-500 text-deep" aria-labelledby="hero-title">
      <div className="container pt-7 md:pt-12">
        <Heading id="hero-title" className="cabin-title font-extrabold lg:whitespace-nowrap">
          {['Titip,', 'terbang,', 'sampai.'].map((w, i) => (
            <React.Fragment key={w}>
              <span className="cabin-word" style={{ ['--i' as string]: i }}>
                {w}
              </span>{' '}
            </React.Fragment>
          ))}
        </Heading>
        <div className="mt-3 grid gap-4 md:mt-6 lg:grid-cols-[1fr_minmax(0,28rem)] lg:items-center lg:gap-8">
          <p className="max-w-md text-base font-medium md:text-xl md:leading-7">Barang dari jauh, dibawakan sesama diaspora.</p>
          <HeroSearch />
        </div>
      </div>
      <ul
        data-open={open || undefined}
        aria-busy={loading}
        aria-label="Bisa dipesan sekarang"
        className="container no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto pb-8 pt-5 md:gap-5 md:pb-12 md:pt-9 lg:grid lg:grid-cols-5 lg:overflow-visible"
      >
        {windows.map((w, i) => (
          <li
            key={w.type === 'trip' ? w.trip.id : `sky-${i}`}
            className="w-[56vw] max-w-[15rem] shrink-0 snap-start lg:w-auto lg:max-w-none"
            style={{ ['--i' as string]: i, ['--lip' as string]: (w.type === 'sky' ? SKY_LIPS : LIPS)[i % 5] }}
            aria-hidden={w.type === 'sky' || undefined}
          >
            <Window view={w} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Window({ view }: { view: HeroWindow }) {
  const pane = (image: string, label?: React.ReactNode, action?: React.ReactNode) => (
    <span className="cabin-pane">
      <span className="cabin-zoom">
        <img src={image} alt="" className="cabin-view" />
      </span>
      {label && (
        <span className="cabin-label absolute inset-0 flex flex-col items-center justify-end gap-2.5 px-[9%] pb-[13%] text-center text-white">
          <span className="line-clamp-2 text-balance text-[15px] font-bold leading-5 xl:text-[17px] xl:leading-[1.35rem]">{label}</span>
          <span className="num inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 text-sm font-bold text-deep">
            {action} <ArrowRight className="h-4 w-4 !stroke-[2.5]" aria-hidden />
          </span>
        </span>
      )}
      <span className="cabin-shade" aria-hidden />
    </span>
  );
  if (view.type === 'sky') return <div className="cabin-window">{pane(SKY)}</div>;
  const link = 'cabin-window focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-deep';
  if (view.type === 'offer')
    return (
      <Link to="/trips/new" className={link}>
        {pane(SKY, 'Bagasi Anda longgar?', 'Pasang trip')}
      </Link>
    );
  const { trip, image } = view;
  return (
    <Link to="/t/$code" params={{ code: trip.code }} className={link}>
      {pane(
        image,
        <>
          <span className="sr-only">
            {KIND_LABEL[trip.kind]}, berangkat {formatDateShort(trip.departureDate)}:{' '}
          </span>
          {trip.kind === 'bagasi' ? `${trip.origin.city} ke ${trip.destination.city}` : trip.title}
        </>,
        priceOf(trip),
      )}
    </Link>
  );
}

function priceOf(trip: PublicTrip) {
  if (trip.kind === 'bagasi') return `${formatMoney(trip.pricePerKg, trip.currency)}/kg`;
  return `mulai ${formatMoney(Math.min(...trip.items.filter((i) => i.left !== 0).map((i) => i.price)), trip.currency)}`;
}

function HeroSearch() {
  const navigate = useNavigate();
  const [q, setQ] = React.useState('');
  return (
    <form
      role="search"
      className="flex gap-2 rounded-2xl bg-white p-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({ to: '/explore', search: q.trim() ? { q: q.trim() } : {} });
      }}
    >
      <label htmlFor="hero-q" className="sr-only">
        Kota atau judul trip
      </label>
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          id="hero-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Riyadh, Jakarta, kurma…"
          className="h-12 w-full rounded-xl bg-transparent pl-11 pr-2 text-base text-navy placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        />
      </div>
      <Button type="submit" className="h-12 bg-navy px-6 text-base text-white hover:bg-navy-600">
        Cari trip
      </Button>
    </form>
  );
}

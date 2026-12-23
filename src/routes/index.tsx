import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, CreditCard, Navigation, PackageCheck, Plane, PlusCircle, Scale, Search, ShoppingBag, Star } from 'lucide-react';
import { myOrdersFn } from '@/backend/orders/functions';
import { searchTripsFn } from '@/backend/trips/functions';
import { EmptyState } from '@/components/listing/display';
import type { PublicTrip } from '@/backend/views';
import { cityCode, formatDate, formatMoney, KIND_LABEL } from '@/components/listing/format';
import { TripDemo } from '@/components/listing/TripDemo';
import { KgPill, RouteDots, TripGrid } from '@/components/listing/TripCard';
import { OrderStatusBadge } from '@/components/orders/parts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import { isOpen } from '@/lib/domain/orders';
import { cn } from '@/lib/utils';

/** Landing (ported from the demo's HomePage): hero with the trip animation, search, soonest trips, how it works. */
export const Route = createFileRoute('/')({ component: Home });

const HOW_STEPS = [
  { icon: Search, title: 'Cari trip', text: 'Pilih rute dan tanggal yang cocok.', short: 'Pilih rute dan tanggal.' },
  { icon: PackageCheck, title: 'Request', text: 'Isi berat, isi titipan dan penerima. Kg langsung ditahan.', short: 'Isi berat dan penerima.' },
  { icon: Scale, title: 'Serah terima', text: 'Titipan ditimbang. Tagihan mengikuti berat aktual.', short: 'Tagihan sesuai berat.' },
  { icon: CreditCard, title: 'Bayar', text: 'Bayar langsung ke rekening di order, unggah bukti.', short: 'Transfer, unggah bukti.' },
  { icon: Star, title: 'Lacak dan nilai', text: 'Pantau sampai tiba, lalu beri bintang.', short: 'Pantau lalu beri bintang.' },
];

function Home() {
  const { user } = useMe();
  const trips = useQuery({ queryKey: ['trips', 'search', {}], queryFn: () => searchTripsFn({ data: { limit: 8 } }) });
  const list = trips.data?.map((r) => r.trip) ?? [];
  return (
    <>
      {user && <ActiveOrders name={user.name.split(' ')[0] ?? ''} />}
      <section className="container pt-4 max-md:px-0 max-md:pt-0 sm:pt-6">
        <div className={cn('relative overflow-hidden rounded-[2rem] bg-slate-100 max-md:rounded-none max-md:rounded-b-3xl', user ? 'max-md:bg-white' : 'max-md:bg-gradient-to-b max-md:from-[#E3F8F4] max-md:to-white')}>
          <div className="grid grid-cols-1 gap-2 px-5 pt-8 max-md:px-4 max-md:pb-6 max-md:pt-6 sm:px-10 sm:pt-14 lg:grid-cols-[1.1fr_1fr] lg:items-end lg:gap-10 lg:px-14">
            <div className="min-w-0 lg:pb-14">
              <h1 className="max-md:text-[1.75rem] max-md:leading-9 text-[2.3rem] font-bold leading-[1.06] text-navy sm:text-5xl lg:text-[3.3rem]">
                Bawa{' '}
                <Chip i={0} rot={-3} className="bg-teal-200 text-navy">
                  rumah
                </Chip>{' '}
                lebih dekat, lewat{' '}
                <Chip i={1} rot={2} className="bg-navy text-white">
                  bagasi
                </Chip>{' '}
                sesama diaspora.
              </h1>
              <p className="mt-2 max-w-[22rem] text-base text-slate-600 md:hidden">Titip lewat bagasi traveler atau pesan barang dari Saudi dan Indonesia.</p>
              <p className="mt-4 max-w-xl text-[17px] max-md:hidden leading-relaxed text-slate-600 sm:mt-6 sm:text-lg">
                Titip oleh-oleh lewat sisa bagasi traveler, atau pesan barang dari Saudi dan Indonesia. Kg tersisa selalu terlihat, semua order tercatat di satu tempat.
              </p>
              {!user && <HeroTicket trip={list.find((t) => t.kind === 'bagasi') ?? list[0]} />}
              <HeroSearch />
            </div>
            <TripDemo className="mx-auto w-full max-w-[460px] max-md:hidden lg:mr-0" />
          </div>
        </div>
      </section>

      <section className="container pt-8 sm:pt-12" aria-labelledby="kind-title">
        <h2 id="kind-title" className="text-xl font-semibold text-navy sm:text-3xl">
          Mau titip apa?
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[1.5fr_1fr]">
          <KindTile kind="bagasi" image="/images/luggage.webp" icon={<Plane className="text-teal-600" />} title="Jastip Bagasi" text="Titip lewat sisa bagasi. Bayar per kg, ditimbang saat serah terima." />
          <KindTile kind="barang" image="/images/shopping.webp" icon={<ShoppingBag className="text-teal-600" />} title="Jastip Barang" text="Pesan barang yang dibelikan penyedia selama perjalanan." />
        </div>
      </section>

      <section className="container pt-8 sm:pt-12" aria-labelledby="soon-title">
        <div className="rounded-[2rem] bg-slate-100 p-4 max-md:rounded-none max-md:bg-transparent max-md:p-0 sm:p-7">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 id="soon-title" className="text-xl font-semibold text-navy sm:text-3xl">
              Segera berangkat
            </h2>
            <Link to="/explore" className="flex shrink-0 items-center gap-1 rounded-lg text-sm font-semibold text-teal-700 hover:underline">
              Lihat semua <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {trips.isLoading ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-72" />
              ))}
            </div>
          ) : list.length ? (
            <>
              <TripGrid trips={list.slice(0, 4)} compact className="md:hidden" />
              <TripGrid trips={list} compact className="max-md:hidden" />
            </>
          ) : (
            <EmptyState
              icon={<Plane />}
              title="Belum ada trip terbuka"
              description="Jadilah yang pertama memasang trip."
              action={
                <Button asChild>
                  <Link to="/trips/new">Pasang trip</Link>
                </Button>
              }
            />
          )}
        </div>
      </section>

      <section className="container pt-12 sm:pt-16" aria-labelledby="how-title">
        <h2 id="how-title" className="text-xl font-semibold text-navy sm:text-3xl">
          Cara kerja
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Gratis untuk klien.<span className="max-md:hidden"> Daftar cukup dengan link masuk saat request pertama.</span>
        </p>
        <ol className="mt-4 divide-y divide-border overflow-hidden rounded-3xl bg-white px-4 shadow-card sm:mt-5 sm:px-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:bg-transparent sm:shadow-none lg:grid-cols-5">
          {HOW_STEPS.map((st, i) => (
            <li key={st.title} className="rise flex items-start gap-4 py-4 sm:block sm:gap-0 sm:rounded-3xl sm:bg-white sm:p-5 sm:shadow-card" style={{ ['--i' as string]: i }}>
              <span className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <st.icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="num hidden text-xs font-bold text-slate-400 sm:inline">0{i + 1}</span>
              </span>
              <span className="min-w-0 sm:mt-3 sm:block">
                <h3 className="text-base font-semibold text-navy">{st.title}</h3>
                <p className="mt-0.5 text-sm leading-snug text-slate-600">
                  <span className="max-md:hidden">{st.text}</span>
                  <span className="md:hidden">{st.short}</span>
                </p>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="container pt-8 md:hidden" aria-label="Contoh tampilan penyedia">
        <div className="overflow-hidden rounded-3xl bg-slate-100 px-4 pt-6">
          <TripDemo className="mx-auto w-full max-w-[460px]" />
        </div>
      </section>

      <section className="container py-14 max-md:pb-0 max-md:pt-8" aria-labelledby="cta-title">
        <div className="grid gap-6 rounded-3xl bg-navy px-6 py-10 max-md:py-6 text-white sm:px-10 sm:py-14 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <h2 id="cta-title" className="text-3xl font-semibold leading-tight max-md:max-w-[15rem] max-md:text-lg max-md:leading-6 sm:text-4xl">
              Pulang kampung dengan bagasi longgar?
            </h2>
            <p className="mt-2 text-base text-white/75 md:hidden">Gratis, tanpa batas order.</p>
            <p className="mt-3 max-w-xl text-white/75 max-md:hidden">Pasang trip gratis, bagikan linknya ke grup WhatsApp, dan terima request tanpa batas jumlah order.</p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Button asChild variant="accent" size="lg">
              <Link to="/trips/new">
                <PlusCircle /> Pasang trip gratis
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}

/** Phone only: the trip behind the hero as a small ticket, as in the 2.0 design. */
function HeroTicket({ trip }: { trip?: PublicTrip }) {
  if (!trip) return null;
  return (
    <Link
      to="/t/$code"
      params={{ code: trip.code }}
      className="relative z-0 mb-11 mt-5 block rounded-[1.25rem] bg-white p-4 shadow-lift before:absolute before:inset-x-3 before:-bottom-2.5 before:top-2.5 before:-z-10 before:rounded-[1.25rem] before:bg-[#A9E4DA] after:absolute after:inset-x-6 after:-bottom-5 after:top-5 after:-z-20 after:rounded-[1.25rem] after:bg-[#CDEFE9] md:hidden"
    >
      <span className="absolute inset-0 -z-[5] rounded-[1.25rem] bg-white" aria-hidden />
      <span className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700">{KIND_LABEL[trip.kind]}</span>
        {trip.kg && <KgPill left={trip.kg.left} total={trip.totalKg} />}
      </span>
      <span className="mt-4 flex items-center gap-3 text-navy">
        <span className="text-2xl font-extrabold">{cityCode(trip.origin.city)}</span>
        <span className="flex flex-1 px-6">
          <RouteDots />
        </span>
        <span className="text-2xl font-extrabold">{cityCode(trip.destination.city)}</span>
      </span>
      <span className="mt-0.5 flex justify-between text-xs text-slate-500">
        <span>{trip.origin.city}</span>
        <span>{trip.destination.city}</span>
      </span>
      <span className="num mt-3 flex flex-col gap-1 border-t border-border pt-3 text-xs text-navy">
        <span className="flex items-center gap-2">
          <Navigation className="h-3 w-3 fill-teal-700 text-teal-700" aria-hidden /> Berangkat {formatDate(trip.departureDate)}
        </span>
        <span className="flex items-center gap-2">
          <Clock className="h-3 w-3 !stroke-[2.5] text-teal-700" aria-hidden /> Batas {formatDate(trip.deadline)}
        </span>
      </span>
    </Link>
  );
}

function Chip({ i, rot, className, children }: { i: number; rot: number; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn('chip-pop inline-block rounded-2xl px-2.5 pb-0.5 shadow-card max-md:rounded-lg max-md:bg-teal-50 max-md:px-2 max-md:pb-0 max-md:text-teal-700 max-md:[transform:none] max-md:[animation:none]', className)} style={{ ['--i' as string]: i, ['--r' as string]: `${rot}deg` }}>
      {children}
    </span>
  );
}

function HeroSearch() {
  const navigate = useNavigate();
  const [q, setQ] = React.useState('');
  return (
    <form
      role="search"
      className="mt-6 flex max-w-md gap-2 max-md:rounded-2xl max-md:bg-slate-100 max-md:p-1 sm:mt-8"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({ to: '/explore', search: q.trim() ? { q: q.trim() } : {} });
      }}
    >
      <label htmlFor="hero-q" className="sr-only">
        Kota atau judul trip
      </label>
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          id="hero-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Riyadh, Jakarta, kurma…"
          className="h-14 w-full rounded-full bg-white pl-12 pr-4 text-base shadow-card max-md:h-12 max-md:rounded-xl max-md:bg-transparent max-md:pr-2 max-md:shadow-none placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        />
      </div>
      <Button type="submit" variant="accent" className="h-14 rounded-full px-6 text-base max-md:h-12 max-md:rounded-xl">
        Cari
      </Button>
    </form>
  );
}

function KindTile({ kind, image, icon, title, text }: { kind: 'bagasi' | 'barang'; image: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link
      to="/explore"
      search={{ kind }}
      className="group flex flex-col gap-3 rounded-3xl bg-white p-2 shadow-card sm:flex-row sm:items-center sm:gap-4 transition duration-200 ease-spring hover:shadow-lift active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
    >
      <img src={image} alt="" loading="lazy" className="h-24 w-full shrink-0 rounded-xl object-cover sm:h-28 sm:w-28 sm:rounded-xl" />
      <span className="min-w-0 flex-1 px-2 pb-2 sm:px-0 sm:py-1 sm:pr-2">
        <span className="flex items-center gap-2 text-base font-semibold text-navy sm:text-lg">
          <span className="[&_svg]:h-5 [&_svg]:w-5">{icon}</span>
          {title}
        </span>
        <span className="mt-0.5 hidden text-sm text-slate-500 sm:block">{text}</span>
        <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700">
          Lihat trip <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </span>
      </span>
    </Link>
  );
}

/** Signed-in clients see their orders in progress first. */
function ActiveOrders({ name }: { name: string }) {
  const q = useQuery({ queryKey: ['orders', 'buyer'], queryFn: () => myOrdersFn({ data: { as: 'buyer' } }) });
  const active = (q.data ?? []).filter((o) => isOpen(o.status));
  if (!active.length) return null;
  return (
    <section className="container pt-4 max-md:pb-2 sm:pt-6" aria-labelledby="mine-title">
      <div className="rounded-[2rem] bg-teal-50 p-4 max-md:rounded-3xl ring-1 ring-teal-100 sm:p-6">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-teal-800">Halo, {name}</p>
            <h2 id="mine-title" className="text-lg font-bold text-navy sm:text-xl">
              Order aktif ({active.length})
            </h2>
          </div>
          <Link to="/orders" className="shrink-0 text-sm font-semibold text-teal-800 hover:underline">
            Semua order
          </Link>
        </div>
        <ul className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
          {active.slice(0, 6).map((o) => (
            <li key={o.id} className="w-[250px] shrink-0">
              <Link to="/orders/$id" params={{ id: o.id }} className="flex h-full flex-col gap-2 rounded-2xl bg-white p-4 shadow-card transition hover:shadow-lift">
                <span className="flex items-center justify-between gap-2">
                  <OrderStatusBadge status={o.status} />
                  <span className="num text-xs text-slate-500">{formatMoney(o.amountDue, o.currency)}</span>
                </span>
                <span className="truncate font-bold text-navy">{o.tripTitle}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

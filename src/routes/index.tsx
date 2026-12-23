import type * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CreditCard, PackageCheck, Plane, PlusCircle, Scale, Search, ShoppingBag, Star } from 'lucide-react';
import { myOrdersFn } from '@/backend/orders/functions';
import { searchTripsFn } from '@/backend/trips/functions';
import { EmptyState } from '@/components/listing/display';
import { formatMoney } from '@/components/listing/format';
import { HeroCabin } from '@/components/listing/HeroCabin';
import { TripGrid } from '@/components/listing/TripCard';
import { OrderStatusBadge } from '@/components/orders/parts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import { isOpen } from '@/lib/domain/orders';

/** Landing (ported from the demo's HomePage): cabin window hero with search, soonest trips, how it works. */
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
      <HeroCabin trips={list} loading={trips.isLoading} />

      <section className="container pt-8 sm:pt-12" aria-labelledby="kind-title">
        <h2 id="kind-title" className="text-xl font-semibold text-navy sm:text-2xl">
          Mau titip apa?
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 md:gap-4">
          <KindTile kind="bagasi" image="/images/luggage.webp" icon={<Plane className="text-teal-600" />} title="Jastip Bagasi" text="Titip lewat sisa bagasi. Bayar per kg, ditimbang saat serah terima." />
          <KindTile kind="barang" image="/images/shopping.webp" icon={<ShoppingBag className="text-teal-600" />} title="Jastip Barang" text="Pesan barang yang dibelikan penyedia selama perjalanan." />
        </div>
      </section>

      <section className="container pt-8 sm:pt-12" aria-labelledby="soon-title">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id="soon-title" className="text-xl font-semibold text-navy sm:text-2xl">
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
      </section>

      <section className="container pt-12 sm:pt-16" aria-labelledby="how-title">
        <h2 id="how-title" className="text-xl font-semibold text-navy sm:text-2xl">
          Cara kerja
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Gratis untuk klien.<span className="max-md:hidden"> Daftar cukup dengan link masuk saat request pertama.</span>
        </p>
        <ol className="mt-4 divide-y divide-border overflow-hidden rounded-3xl bg-white px-4 shadow-card lg:grid lg:grid-cols-5 lg:divide-x lg:divide-y-0 lg:px-0">
          {HOW_STEPS.map((st, i) => (
            <li key={st.title} className="rise flex items-start gap-4 py-4 lg:block lg:p-5" style={{ ['--i' as string]: i }}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <st.icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span className="min-w-0 lg:mt-3 lg:block">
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

      <section className="container py-14 max-md:pb-0 max-md:pt-8" aria-labelledby="cta-title">
        <div className="grid gap-6 rounded-3xl bg-navy px-6 py-10 max-md:py-6 text-white sm:px-10 sm:py-14 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <h2 id="cta-title" className="text-3xl font-semibold leading-tight max-md:max-w-[15rem] max-md:text-[1rem]/[1.375rem] max-md:leading-6">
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

function KindTile({ kind, image, icon, title, text }: { kind: 'bagasi' | 'barang'; image: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link
      to="/explore"
      search={{ kind }}
      className="group flex flex-col gap-3 rounded-3xl bg-white p-2 shadow-card sm:flex-row sm:items-center sm:gap-4 transition-[transform,box-shadow] duration-200 ease-snap hover:shadow-lift active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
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
    <section className="container py-4 sm:py-6" aria-labelledby="mine-title">
      <div className="rounded-3xl bg-teal-50 p-4 ring-1 ring-teal-100 sm:p-5">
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
              <Link to="/orders/$id" params={{ id: o.id }} className="flex h-full flex-col gap-2 rounded-2xl bg-white p-4 shadow-card transition-shadow hover:shadow-lift">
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

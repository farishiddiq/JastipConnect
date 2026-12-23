import * as React from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { z } from 'zod';
import { searchTripsFn } from '@/backend/trips/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { COUNTRIES, formatKg } from '@/components/listing/format';
import { TripGrid } from '@/components/listing/TripCard';
import { useCatalog } from '@/components/listing/useCatalog';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/form';
import { Skeleton, Tabs } from '@/components/ui/misc';

/** Browse open trips: search, kind, route and minimum kg left (backlog 1.1, 3.1). */
const search = z.object({
  q: z.string().max(80).optional().catch(undefined),
  kind: z.enum(['bagasi', 'barang']).optional().catch(undefined),
  origin: z.string().max(60).optional().catch(undefined),
  destination: z.string().max(60).optional().catch(undefined),
  minKg: z.coerce.number().min(0).max(1000).optional().catch(undefined),
});
type Search = z.infer<typeof search>;

export const Route = createFileRoute('/explore')({
  validateSearch: search,
  head: () => ({ meta: [{ title: 'Cari trip · JastipConnect' }] }),
  component: Explore,
});

const CITIES = COUNTRIES.flatMap((c) => c.cities);

function Explore() {
  const s = Route.useSearch();
  const navigate = useNavigate({ from: '/explore' });
  const catalog = useCatalog();
  const set = (patch: Partial<Search>) => navigate({ search: (p: Search) => clean({ ...p, ...patch }), replace: true });
  const q = useQuery({
    queryKey: ['trips', 'search', s],
    queryFn: () => searchTripsFn({ data: { ...s, limit: 60 } }),
    placeholderData: keepPreviousData,
  });
  const chips: { label: string; off: Partial<Search> }[] = [
    ...(s.q ? [{ label: `“${s.q}”`, off: { q: undefined } }] : []),
    ...(s.origin ? [{ label: `Dari ${s.origin}`, off: { origin: undefined } }] : []),
    ...(s.destination ? [{ label: `Ke ${s.destination}`, off: { destination: undefined } }] : []),
    ...(s.minKg ? [{ label: `Sisa ${formatKg(s.minKg)}+`, off: { minKg: undefined } }] : []),
  ];
  const filters = [s.origin, s.destination, s.minKg].filter(Boolean).length;
  const [more, setMore] = React.useState(filters > 0);
  const [text, setText] = useSynced(s.q ?? '');

  return (
    <div className="container py-6 sm:py-8">
      <PageHeader title="Cari trip" description={catalog.data?.paidPlansEnabled ? 'Unggulan dulu, lalu yang paling cepat berangkat.' : 'Yang paling cepat berangkat dulu.'} />
      <div className="lg:flex lg:items-center lg:gap-3">
        <form
          role="search"
          className="flex gap-2 lg:flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: text.trim() || undefined });
          }}
        >
          <label htmlFor="explore-q" className="sr-only">
            Kata kunci
          </label>
          <div className="flex min-w-0 flex-1 items-center rounded-2xl bg-white p-1.5 shadow-card">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
              <Input id="explore-q" value={text} onChange={(e) => setText(e.target.value)} placeholder="Kota, trip, atau barang" className="h-10 border-0 pl-11 pr-2" />
            </div>
            <Button type="submit" className="h-10">
              Cari
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            className="relative h-[52px] shrink-0 rounded-2xl border-0 shadow-card max-md:w-[52px] max-md:px-0"
            aria-label={`Filter rute dan kg${filters ? `, ${filters} aktif` : ''}`}
            aria-expanded={more}
            aria-controls="explore-filters"
            onClick={() => setMore(!more)}
          >
            <SlidersHorizontal /> <span className="max-md:hidden">Filter</span>
            {filters > 0 && <span className="num flex h-5 min-w-5 items-center justify-center rounded-full bg-teal-700 px-1 text-[11px] font-bold text-white max-md:absolute max-md:right-1.5 max-md:top-1.5">{filters}</span>}
          </Button>
        </form>

        <Tabs
          className="mt-3 max-w-md lg:mt-0 lg:w-80 lg:p-1.5"
          label="Jenis jastip"
          value={s.kind ?? 'all'}
          onChange={(v) => set({ kind: v === 'all' ? undefined : v, minKg: v === 'barang' ? undefined : s.minKg })}
          items={[
            { value: 'all', label: 'Semua' },
            { value: 'bagasi', label: 'Bagasi' },
            { value: 'barang', label: 'Barang' },
          ]}
        />
      </div>

      {more && <Filters s={s} onSet={set} />}

      {chips.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Pencarian aktif">
          {chips.map((c) => (
            <li key={c.label}>
              <button
                type="button"
                aria-label={`Hapus: ${c.label}`}
                onClick={() => set(c.off)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-teal-50 pl-3.5 pr-2.5 text-[13px] font-semibold text-teal-800 transition-colors hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                {c.label} <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-6 max-md:mt-4" aria-live="polite" aria-labelledby="results-title">
        <h2 id="results-title" className={q.data?.length ? 'mb-3 text-sm font-normal text-slate-500' : 'sr-only'}>
          {q.data?.length ? `${q.data.length} trip` : 'Hasil'}
        </h2>
        {q.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-96" />
            ))}
          </div>
        ) : q.data?.length ? (
          <TripGrid savable trips={q.data.map((r) => r.trip)} providers={q.data.map((r) => r.provider)} />
        ) : (
          <EmptyState
            icon={<Search />}
            title="Tidak ada trip yang cocok"
            description="Coba kata kunci lain atau hapus filter."
            action={
              <Button variant="outline" onClick={() => navigate({ search: {}, replace: true })}>
                Hapus filter
              </Button>
            }
          />
        )}
      </section>
    </div>
  );
}

/** A field's own text that follows the address when it changes elsewhere (a removed chip, the back button). */
function useSynced(value: string) {
  const [text, setText] = React.useState(value);
  React.useEffect(() => setText(value), [value]);
  return [text, setText] as const;
}

/** Route and kg left. A field applies when it is left or on Enter. */
function Filters({ s, onSet }: { s: Search; onSet: (patch: Partial<Search>) => void }) {
  const [origin, setOrigin] = useSynced(s.origin ?? '');
  const [destination, setDestination] = useSynced(s.destination ?? '');
  const [kg, setKg] = useSynced(s.minKg ? String(s.minKg) : '');
  const apply = () => {
    const next = { origin: origin.trim() || undefined, destination: destination.trim() || undefined, minKg: Number(kg) || undefined };
    if (next.origin !== s.origin || next.destination !== s.destination || next.minKg !== s.minKg) onSet(next);
  };
  return (
    <form
      id="explore-filters"
      aria-label="Filter"
      className="mt-3 grid gap-3 rounded-3xl bg-white p-4 shadow-card max-md:grid-cols-2 md:grid-cols-3"
      onBlur={apply}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <div>
        <Label htmlFor="explore-origin">Dari kota</Label>
        <Input id="explore-origin" list="explore-cities" value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Riyadh" />
      </div>
      <div>
        <Label htmlFor="explore-dest">Ke kota</Label>
        <Input id="explore-dest" list="explore-cities" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Jakarta" />
      </div>
      {s.kind !== 'barang' && (
        <div className="max-md:col-span-2">
          <Label htmlFor="explore-kg">Sisa minimal (kg)</Label>
          <Input id="explore-kg" type="number" inputMode="decimal" min={0} max={1000} value={kg} onChange={(e) => setKg(e.target.value)} placeholder="5" />
        </div>
      )}
      <button type="submit" hidden />
      <datalist id="explore-cities">
        {CITIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </form>
  );
}

function clean(s: Search): Search {
  return Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined && v !== '')) as Search;
}

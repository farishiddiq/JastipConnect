import * as React from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { z } from 'zod';
import { searchTripsFn } from '@/backend/trips/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { COUNTRIES } from '@/components/listing/format';
import { TripGrid } from '@/components/listing/TripCard';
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
  const set = (patch: Partial<Search>) => navigate({ search: (p: Search) => clean({ ...p, ...patch }), replace: true });
  const q = useQuery({
    queryKey: ['trips', 'search', s],
    queryFn: () => searchTripsFn({ data: { ...s, limit: 60 } }),
    placeholderData: keepPreviousData,
  });
  const [text, setText] = React.useState(s.q ?? '');
  const [more, setMore] = React.useState(!!(s.origin || s.destination || s.minKg));

  return (
    <div className="container py-6 sm:py-8">
      <PageHeader title="Cari trip" description={
          <>
            <span className="max-md:hidden">Semua trip yang masih menerima request, yang paling cepat berangkat di atas.</span>
            <span className="md:hidden">Paling cepat berangkat di atas.</span>
          </>
        } />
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
          <Input id="explore-q" value={text} onChange={(e) => setText(e.target.value)} placeholder="Kota atau judul trip" className="h-10 border-0 pl-11 pr-2" />
        </div>
        <Button type="submit" className="h-10">
          Cari
        </Button>
        </div>
        <Button type="button" variant="outline" size="icon" className="h-[52px] w-[52px] shrink-0 rounded-2xl border-0 shadow-card max-md:h-12 max-md:w-12 max-md:self-center" aria-label="Filter rute dan kg" aria-expanded={more} onClick={() => setMore(!more)}>
          <SlidersHorizontal />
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

      {more && (
        <div key={`${s.origin}|${s.destination}|${s.minKg}`} className="mt-3 grid gap-3 rounded-3xl bg-white p-4 shadow-card sm:grid-cols-3">
          <datalist id="explore-cities">
            {CITIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <div>
            <Label htmlFor="explore-origin">Dari kota</Label>
            <Input id="explore-origin" list="explore-cities" defaultValue={s.origin} onBlur={(e) => set({ origin: e.target.value.trim() || undefined })} placeholder="Riyadh" />
          </div>
          <div>
            <Label htmlFor="explore-dest">Ke kota</Label>
            <Input id="explore-dest" list="explore-cities" defaultValue={s.destination} onBlur={(e) => set({ destination: e.target.value.trim() || undefined })} placeholder="Jakarta" />
          </div>
          {s.kind !== 'barang' && (
            <div>
              <Label htmlFor="explore-kg">Sisa minimal (kg)</Label>
              <Input
                id="explore-kg"
                type="number"
                inputMode="decimal"
                min={0}
                max={1000}
                defaultValue={s.minKg}
                onBlur={(e) => set({ minKg: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="5"
              />
            </div>
          )}
        </div>
      )}

      <div className="mt-6 max-md:mt-4" aria-live="polite">
        {q.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-96" />
            ))}
          </div>
        ) : q.data?.length ? (
          <>
            <p className="mb-3 text-sm text-slate-500">{q.data.length} trip</p>
            <TripGrid savable trips={q.data.map((r) => r.trip)} providers={q.data.map((r) => r.provider)} />
          </>
        ) : (
          <EmptyState
            icon={<Search />}
            title="Tidak ada trip yang cocok"
            description="Coba kata kunci lain atau hapus filter."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setText('');
                  navigate({ search: {}, replace: true });
                }}
              >
                Hapus filter
              </Button>
            }
          />
        )}
      </div>
    </div>
  );
}

function clean(s: Search): Search {
  return Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined && v !== '')) as Search;
}

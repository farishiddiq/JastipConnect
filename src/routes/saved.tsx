import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, Briefcase, Navigation } from 'lucide-react';
import { mySavedFn } from '@/backend/profile/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { formatDate } from '@/components/layout/format';
import { route } from '@/components/layout/AppLayout';
import { RouteLine } from '@/components/listing/TripCard';
import { ProviderLabels } from '@/components/profile/Labels';
import { SaveButton } from '@/components/profile/SaveButton';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';

/** Saved listings (kept from the demo). */
export const Route = createFileRoute('/saved')({
  head: () => ({ meta: [{ title: 'Tersimpan · JastipConnect' }] }),
  component: SavedPage,
});

function SavedPage() {
  const { user, loading } = useMe();
  const signIn = useSignIn();
  const saved = useQuery({ queryKey: ['saved'], queryFn: () => mySavedFn(), enabled: !!user });
  return (
    <div className="container max-w-3xl py-8 sm:py-12">
      <h1 className="text-[2rem] font-bold leading-tight max-md:text-[1.75rem] text-navy">Tersimpan</h1>
      {loading ? null : !user ? (
        <Card className="mt-6 p-6">
          <p className="text-slate-600">Masuk untuk melihat listing yang Anda simpan.</p>
          <Button className="mt-4" onClick={() => signIn({ next: '/saved' })}>
            Masuk
          </Button>
        </Card>
      ) : saved.data && saved.data.length === 0 ? (
        <Card className="mt-6 flex flex-col items-center p-10 text-center">
          <Bookmark className="h-10 w-10 text-slate-300" aria-hidden />
          <p className="mt-3 font-semibold text-navy">Belum ada listing tersimpan</p>
          <p className="text-sm text-slate-500">Ketuk ikon hati di listing untuk menyimpannya di sini.</p>
          <Button asChild variant="outline" className="mt-4">
            <Link to={route('/explore')}>Jelajahi trip</Link>
          </Button>
        </Card>
      ) : (
        <ul className="mt-6 space-y-3">
          {saved.data?.map(({ trip, provider }) => (
            <li key={trip.id}>
              <Card className="relative flex items-start gap-3 p-4">
                <Link to={route(`/t/${trip.code}`)} className="min-w-0 flex-1">
                  <div className="max-md:hidden">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{trip.kind === 'bagasi' ? 'Jastip Bagasi' : 'Jastip Barang'}</p>
                    <p className="font-bold text-navy">{trip.title}</p>
                    <p className="text-sm text-slate-600">
                      {trip.origin.city} → {trip.destination.city} · berangkat {formatDate(trip.departureDate)}
                      {trip.kg ? ` · sisa ${trip.kg.left} kg` : ''}
                    </p>
                    {trip.status !== 'open' && <p className="mt-1 text-xs font-semibold text-amber-700">Tidak menerima order lagi</p>}
                    {provider && (
                      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                        {provider.name} <ProviderLabels provider={provider} />
                      </p>
                    )}
                  </div>
                  <div className="md:hidden">
                    <p className="pr-12 text-xs font-semibold uppercase tracking-wide text-slate-500">{trip.kind === 'bagasi' ? 'Jastip Bagasi' : 'Jastip Barang'}</p>
                    <p className="mt-0.5 pr-12 text-base font-bold text-navy">{trip.title}</p>
                    <RouteLine from={trip.origin.city} to={trip.destination.city} className="mt-1.5" />
                    <dl className="mt-2.5 divide-y divide-teal-100 rounded-xl bg-teal-50 px-2.5 text-sm">
                      <div className="flex min-h-9 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                          <Navigation className="h-3 w-3 fill-current" aria-hidden />
                        </span>
                        <dt className="flex-1 text-slate-600">Berangkat</dt>
                        <dd className="num font-bold text-navy">{formatDate(trip.departureDate)}</dd>
                      </div>
                      {trip.kg && (
                        <div className="flex min-h-9 items-center gap-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                            <Briefcase className="h-3 w-3 fill-current" aria-hidden />
                          </span>
                          <dt className="flex-1 text-slate-600">Sisa bagasi</dt>
                          <dd className="num flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-navy">
                            <span className="h-1.5 w-7 overflow-hidden rounded-full bg-slate-200" aria-hidden>
                              <span className="block h-full rounded-full bg-teal-500" style={{ width: `${trip.totalKg ? Math.max(6, Math.min(100, (trip.kg.left / trip.totalKg) * 100)) : 50}%` }} />
                            </span>
                            {trip.kg.left} kg
                          </dd>
                        </div>
                      )}
                    </dl>
                    {trip.status !== 'open' && <p className="mt-2 text-xs font-semibold text-amber-700">Tidak menerima order lagi</p>}
                    {provider && (
                      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                        {provider.name} <ProviderLabels provider={provider} />
                      </p>
                    )}
                  </div>
                </Link>
                <SaveButton tripId={trip.id} className="max-md:absolute max-md:right-3 max-md:top-3" />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

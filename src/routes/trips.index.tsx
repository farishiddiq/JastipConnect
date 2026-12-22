import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, ExternalLink, FileSpreadsheet, Package, Pencil, PlaneTakeoff, PlusCircle } from 'lucide-react';
import { toast } from 'sonner';
import { closeTripFn, completeTripFn, myTripsFn } from '@/backend/trips/functions';
import { EmptyState, PageHeader, ViewCount } from '@/components/listing/display';
import { formatDate, formatKg, formatMoney, KIND_LABEL, TRIP_STATUS_LABEL } from '@/components/listing/format';
import { RouteLine } from '@/components/listing/TripCard';
import { ShareTripButton } from '@/components/listing/ShareTrip';
import { SignedIn } from '@/components/listing/SignedIn';
import { PromotePanel } from '@/components/plans/PromotePanel';
import { TicketUpload } from '@/components/profile/TicketUpload';
import { PublishProblemNote, usePublish } from '@/components/trips/publish';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { errorMessage, unwrap } from '@/lib/errors';

/** "Trip saya": the provider's trips with publish, close and complete, and the way into each order sheet. */
export const Route = createFileRoute('/trips/')({
  head: () => ({ meta: [{ title: 'Trip saya · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat trip Anda.">
      <MyTrips />
    </SignedIn>
  ),
});

type MyTrip = Awaited<ReturnType<typeof myTripsFn>>[number];

function MyTrips() {
  const q = useQuery({ queryKey: ['trips', 'mine'], queryFn: () => myTripsFn() });
  return (
    <div className="container max-w-4xl py-6 sm:py-8">
      <PageHeader
        title="Trip saya"
        actions={
          <Button asChild variant="accent">
            <Link to="/trips/new">
              <PlusCircle /> Pasang trip
            </Link>
          </Button>
        }
      />
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : q.data?.length ? (
        <ul className="space-y-4">
          {q.data.map((t) => (
            <li key={t.id}>
              <TripRow trip={t} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<Package />}
          title="Belum ada trip"
          description="Pasang trip pertama Anda. Gratis."
          action={
            <Button asChild>
              <Link to="/trips/new">Pasang trip</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}

function TripRow({ trip }: { trip: MyTrip }) {
  const qc = useQueryClient();
  const { publish, busy, problem } = usePublish();
  const [working, setWorking] = React.useState(false);
  const removed = !!trip.removedAt;

  async function run(fn: typeof closeTripFn | typeof completeTripFn, done: string) {
    setWorking(true);
    try {
      unwrap(await fn({ data: { tripId: trip.id } }));
      toast.success(done);
      await qc.invalidateQueries({ queryKey: ['trips'] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span className="mr-0.5">{KIND_LABEL[trip.kind]}</span>
          <Badge tone={trip.status === 'open' ? 'teal' : 'muted'}>{TRIP_STATUS_LABEL[trip.status]}</Badge>
          {removed && <Badge tone="red">Dihapus admin{trip.removedReason ? `: ${trip.removedReason}` : ''}</Badge>}
          {trip.ticketStatus === 'pending' && <Badge tone="amber">Tiket diperiksa</Badge>}
          {trip.ticketVerified && <Badge tone="teal">Tiket terverifikasi</Badge>}
        </p>
        <h2 className="mt-2 text-lg font-bold leading-snug text-navy">{trip.title}</h2>
        <RouteLine from={trip.origin.city} to={trip.destination.city} className="mt-2" />
        <dl className="mt-3 grid grid-cols-2 divide-x divide-border rounded-2xl bg-slate-50 py-3">
          <div className="flex items-center gap-2.5 px-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <PlaneTakeoff className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <div>
              <dt className="text-xs text-slate-500">Berangkat</dt>
              <dd className="num text-sm font-bold text-navy">{formatDate(trip.departureDate)}</dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <Clock className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <div>
              <dt className="text-xs text-slate-500">Batas</dt>
              <dd className="num text-sm font-bold text-navy">{formatDate(trip.deadline)}</dd>
            </div>
          </div>
        </dl>
        {trip.kg && trip.totalKg ? (
          <div className="mt-3">
            <p className="num flex items-baseline justify-between text-xs text-slate-600">
              <span>Sisa bagasi</span>
              <span className="text-sm font-bold text-navy">
                {formatKg(trip.kg.left)} dari {formatKg(trip.totalKg)}
              </span>
            </p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
              <div className="h-full rounded-full bg-teal-500" style={{ width: `${Math.max(0, Math.min(100, ((trip.totalKg - trip.kg.left) / trip.totalKg) * 100))}%` }} />
            </div>
          </div>
        ) : (
          <p className="num mt-3 text-sm font-semibold text-navy">{trip.items.length} barang</p>
        )}
        <p className="mt-3 flex flex-wrap items-center gap-2">
          {trip.kg && <span className="num rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700">{formatMoney(trip.pricePerKg, trip.currency)}/kg</span>}
          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1">
            <ViewCount n={trip.viewCount} />
          </span>
        </p>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2 border-t border-border pt-4 [&>*]:w-full [&>*]:px-2 [&>*:nth-child(-n+2)]:col-span-2 [&>*:nth-child(-n+2)]:px-4">
        {trip.status === 'draft' && !removed && (
          trip.kind === 'barang' && !trip.items.length ? (
            <Button asChild>
              <Link to="/trips/$id/items" params={{ id: trip.id }}>Tambah barang</Link>
            </Button>
          ) : (
            <Button disabled={busy} onClick={() => publish(trip.id)}>
              {busy ? 'Menerbitkan…' : 'Terbitkan'}
            </Button>
          )
        )}
        {trip.status !== 'draft' && (
          <Button asChild variant={trip.status === 'open' ? 'default' : 'outline'}>
            <Link to="/trips/$id/sheet" params={{ id: trip.id }}>
              <FileSpreadsheet /> Lembar order
            </Link>
          </Button>
        )}
        {trip.status === 'open' && <ShareTripButton trip={trip} />}
        {trip.status !== 'completed' && (
          <Button asChild variant="outline">
            <Link to="/trips/$id/edit" params={{ id: trip.id }}>
              <Pencil /> Ubah
            </Link>
          </Button>
        )}
        {trip.kind === 'barang' && trip.status !== 'completed' && trip.items.length > 0 && (
          <Button asChild variant="outline">
            <Link to="/trips/$id/items" params={{ id: trip.id }}>Barang</Link>
          </Button>
        )}
        <Button asChild variant="ghost">
          <Link to="/t/$code" params={{ code: trip.code }}>
            <ExternalLink /> Lihat
          </Link>
        </Button>
        {trip.status === 'closed' && !removed && (
          <Button variant="ghost" disabled={busy} onClick={() => publish(trip.id)}>
            Buka lagi
          </Button>
        )}
        {trip.status === 'open' && (
          <ConfirmButton
            variant="ghost"
            disabled={working}
            title="Tutup trip?"
            description="Request baru tidak bisa masuk lagi."
            confirmLabel="Ya, tutup trip"
            onConfirm={() => run(closeTripFn, 'Trip ditutup')}
          >
            Tutup
          </ConfirmButton>
        )}
        {(trip.status === 'open' || trip.status === 'closed') && (
          <ConfirmButton
            variant="ghost"
            disabled={working}
            title="Tandai trip selesai?"
            description="Trip yang selesai tidak bisa diubah atau dibuka lagi."
            confirmLabel="Ya, trip selesai"
            onConfirm={() => run(completeTripFn, 'Trip selesai')}
          >
            Selesai
          </ConfirmButton>
        )}
      </div>
      <PublishProblemNote problem={problem} />
      {trip.status !== 'draft' && trip.status !== 'completed' && (
        <div className="empty:hidden mt-4 space-y-3">
          <PromotePanel tripId={trip.id} />
          <TicketUpload tripId={trip.id} />
        </div>
      )}
    </Card>
  );
}

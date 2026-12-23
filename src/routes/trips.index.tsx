import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Clock, ExternalLink, FileSpreadsheet, MoreHorizontal, Navigation, Package, Pencil, PlusCircle, RotateCcw, ShoppingBag, Sparkles, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { myOrdersFn } from '@/backend/orders/functions';
import { closeTripFn, completeTripFn, myTripsFn } from '@/backend/trips/functions';
import { EmptyState, IconFact, PageHeader, ViewCount } from '@/components/listing/display';
import { coverFor, formatDate, formatDateShort, formatKg, formatMoney, KIND_LABEL } from '@/components/listing/format';
import { RouteLine } from '@/components/listing/TripCard';
import { ShareTripButton } from '@/components/listing/ShareTrip';
import { SignedIn } from '@/components/listing/SignedIn';
import { orderTask } from '@/components/orders/task';
import { CheckoutDialog } from '@/components/plans/Checkout';
import { PlanStrip, usePlan } from '@/components/plans/PlanStrip';
import { TicketUpload } from '@/components/profile/TicketUpload';
import { PublishProblemNote, usePublish } from '@/components/trips/publish';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, type Question } from '@/components/ui/confirm';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { errorMessage, unwrap } from '@/lib/errors';

/**
 * "Trip saya": the provider's trips by state, open ones first. Everyday actions are buttons (order sheet, share, edit);
 * what happens once in a trip's life (boost, reopen, close, complete) sits in the menu.
 */
export const Route = createFileRoute('/trips/')({
  head: () => ({ meta: [{ title: 'Trip saya · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat trip Anda.">
      <MyTrips />
    </SignedIn>
  ),
});

type MyTrip = Awaited<ReturnType<typeof myTripsFn>>[number];

const GROUPS = [
  { status: 'open', title: 'Buka' },
  { status: 'draft', title: 'Draf' },
  { status: 'closed', title: 'Ditutup' },
  { status: 'completed', title: 'Selesai' },
] as const;

function MyTrips() {
  const q = useQuery({ queryKey: ['trips', 'mine'], queryFn: () => myTripsFn() });
  const orders = useQuery({ queryKey: ['orders', 'provider'], queryFn: () => myOrdersFn({ data: { as: 'provider' } }) });
  const tasks = (tripId: string) => (orders.data ?? []).filter((o) => o.tripId === tripId && orderTask(o, 'provider')?.mine).length;
  return (
    <div className="container max-w-5xl py-6 sm:py-8">
      <PageHeader
        title="Trip saya"
        actions={
          <Button asChild>
            <Link to="/trips/new">
              <PlusCircle /> Pasang trip
            </Link>
          </Button>
        }
      />
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : q.data?.length ? (
        <div className="space-y-8">
          <PlanStrip />
          {GROUPS.map((g) => {
            const trips = q.data.filter((t) => t.status === g.status);
            if (!trips.length) return null;
            return (
              <section key={g.status} aria-label={g.title}>
                <h2 className="mb-3 text-lg font-bold text-navy">
                  {g.title} <span className="num font-normal text-slate-500">{trips.length}</span>
                </h2>
                <ul className={g.status === 'completed' ? 'divide-y divide-border overflow-hidden rounded-3xl bg-white shadow-card' : 'space-y-4'}>
                  {trips.map((t) => (
                    <li key={t.id}>{g.status === 'completed' ? <DoneRow trip={t} tasks={tasks(t.id)} /> : <TripRow trip={t} tasks={tasks(t.id)} />}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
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

const TaskBadge = ({ n }: { n: number }) => (n ? <Badge tone="amber">{n} perlu tindakan</Badge> : null);

/** A finished trip is history: one line, with its orders. */
function DoneRow({ trip, tasks }: { trip: MyTrip; tasks: number }) {
  return (
    <div className="flex items-center gap-3 p-3 sm:px-5">
      <img src={coverFor(trip)} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-sm font-semibold leading-5 text-navy">{trip.title}</h3>
        <p className="num mt-0.5 truncate text-[13px] text-slate-500">
          {trip.origin.city} ke {trip.destination.city} · {formatDate(trip.departureDate)}
        </p>
        <TaskBadge n={tasks} />
      </div>
      <Button asChild variant="outline" size="sm" className="shrink-0">
        <Link to="/trips/$id/sheet" params={{ id: trip.id }}>
          <FileSpreadsheet /> <span className="max-sm:sr-only">Lembar order</span>
        </Link>
      </Button>
    </div>
  );
}

function TripRow({ trip, tasks }: { trip: MyTrip; tasks: number }) {
  const qc = useQueryClient();
  const { publish, busy, problem } = usePublish();
  const plans = usePlan().data?.enabled;
  const [question, setQuestion] = React.useState<Question | null>(null);
  const [boosting, setBoosting] = React.useState(false);
  const removed = !!trip.removedAt;
  const draft = trip.status === 'draft';
  const open = trip.status === 'open';
  const noItems = trip.kind === 'barang' && !trip.items.length;
  const late = open && trip.deadline < new Date().toISOString().slice(0, 10);

  async function run(fn: typeof closeTripFn | typeof completeTripFn, done: string) {
    try {
      unwrap(await fn({ data: { tripId: trip.id } }));
      toast.success(done);
      await qc.invalidateQueries({ queryKey: ['trips'] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="md:flex md:gap-5">
        <img src={coverFor(trip)} alt="" className="w-40 shrink-0 self-stretch rounded-2xl object-cover max-md:hidden lg:w-48" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span className="mr-0.5">{KIND_LABEL[trip.kind]}</span>
            <TaskBadge n={tasks} />
            {late && <Badge tone="amber">Batas sudah lewat</Badge>}
            {removed && <Badge tone="red">Dihapus admin{trip.removedReason ? `: ${trip.removedReason}` : ''}</Badge>}
            {trip.featuredUntil && (
              <Badge>
                <Sparkles aria-hidden /> Unggulan sampai {formatDateShort(new Date(trip.featuredUntil).toISOString().slice(0, 10))}
              </Badge>
            )}
            {trip.ticketVerified && <Badge tone="teal">Tiket terverifikasi</Badge>}
          </p>
          <h3 className="mt-2 text-lg font-bold leading-snug text-navy">{trip.title}</h3>
          <RouteLine from={trip.origin.city} to={trip.destination.city} className="mt-2" />
          <dl className="mt-3 grid grid-cols-2 divide-x divide-border rounded-xl bg-slate-50 py-3">
            <IconFact icon={<Clock aria-hidden />} label="Batas" value={formatDate(trip.deadline)} />
            <IconFact icon={<Navigation className="fill-current" aria-hidden />} label="Berangkat" value={formatDate(trip.departureDate)} />
          </dl>
          {trip.kg && trip.totalKg ? (
            <div className="mt-3">
              <p className="num flex items-baseline justify-between text-xs text-slate-600">
                <span>Sisa bagasi · {formatMoney(trip.pricePerKg, trip.currency)}/kg</span>
                <span className="text-sm font-bold text-navy">
                  {formatKg(trip.kg.left)} dari {formatKg(trip.totalKg)}
                </span>
              </p>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
                <div className="h-full rounded-full bg-teal-500" style={{ width: `${Math.max(0, Math.min(100, (trip.kg.left / trip.totalKg) * 100))}%` }} />
              </div>
            </div>
          ) : (
            <p className="num mt-3 text-sm font-semibold text-navy">{trip.items.length} barang</p>
          )}
          {!draft && <ViewCount n={trip.viewCount} className="mt-3" />}
        </div>
      </div>

      {/* Phones: the two main actions, then the small ones. One row from md up. */}
      <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 md:flex-row">
        <div className="flex gap-2 max-md:[&>*]:flex-1">
          {draft && !removed && !noItems && (
            <Button disabled={busy} onClick={() => publish(trip.id)}>
              {busy ? 'Menerbitkan…' : 'Terbitkan'}
            </Button>
          )}
          {!draft && (
            <Button asChild variant={open ? 'default' : 'outline'}>
              <Link to="/trips/$id/sheet" params={{ id: trip.id }}>
                <FileSpreadsheet /> Lembar order
              </Link>
            </Button>
          )}
          {trip.kind === 'barang' && !removed && (
            <Button asChild variant={draft && noItems ? 'default' : 'outline'}>
              <Link to="/trips/$id/items" params={{ id: trip.id }}>
                <ShoppingBag /> {noItems ? 'Tambah barang' : 'Barang'}
              </Link>
            </Button>
          )}
          {trip.kind === 'bagasi' && open && <ShareTripButton trip={trip} />}
        </div>
        <div className="flex gap-2 max-md:[&>*:not(:last-child)]:min-w-0 max-md:[&>*:not(:last-child)]:flex-1 max-[359px]:[&>*:not(:last-child)_svg]:hidden">
          {trip.kind === 'barang' && open && <ShareTripButton trip={trip} variant="ghost" className="max-md:bg-slate-100 max-md:px-2" />}
          <Button asChild variant="ghost" className="max-md:bg-slate-100 max-md:px-2">
            <Link to="/trips/$id/edit" params={{ id: trip.id }}>
              <Pencil /> Ubah
            </Link>
          </Button>
          <Button asChild variant="ghost" className="max-md:bg-slate-100 max-md:px-2">
            <Link to="/t/$code" params={{ code: trip.code }}>
              <ExternalLink /> Lihat
            </Link>
          </Button>
          {!draft && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="shrink-0 max-md:bg-slate-100" aria-label={`Aksi lain untuk ${trip.title}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {plans && open && !removed && (
                  <DropdownMenuItem onSelect={() => setBoosting(true)}>
                    <Sparkles /> {trip.featuredUntil ? 'Perpanjang boost' : 'Boost trip'}
                  </DropdownMenuItem>
                )}
                {trip.status === 'closed' && !removed && (
                  <DropdownMenuItem disabled={busy} onSelect={() => publish(trip.id)}>
                    <RotateCcw /> Buka lagi
                  </DropdownMenuItem>
                )}
                {open && (
                  <DropdownMenuItem
                    onSelect={() =>
                      setQuestion({
                        title: 'Tutup trip?',
                        description: 'Request baru tidak bisa masuk lagi.',
                        confirmLabel: 'Ya, tutup trip',
                        onConfirm: () => run(closeTripFn, 'Trip ditutup'),
                      })
                    }
                  >
                    <XCircle /> Tutup trip
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onSelect={() =>
                    setQuestion({
                      title: 'Tandai trip selesai?',
                      description: 'Trip yang selesai tidak bisa diubah atau dibuka lagi.',
                      confirmLabel: 'Ya, trip selesai',
                      onConfirm: () => run(completeTripFn, 'Trip selesai'),
                    })
                  }
                >
                  <CheckCheck /> Tandai selesai
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      <PublishProblemNote problem={problem} />
      {!draft && !removed && !trip.ticketVerified && (
        <div className="mt-4">
          <TicketUpload tripId={trip.id} />
        </div>
      )}
      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
      {boosting && (
        <CheckoutDialog
          kind="boost"
          tripId={trip.id}
          onClose={() => {
            setBoosting(false);
            void qc.invalidateQueries({ queryKey: ['trips'] });
          }}
        />
      )}
    </Card>
  );
}

import { Link } from '@tanstack/react-router';
import { BadgeCheck, Briefcase, Clock, Navigation, Plane, ShoppingBag, Sparkles, Star, Ticket } from 'lucide-react';
import type { ProviderCard, PublicTrip } from '@/backend/views';
import { Avatar } from '@/components/listing/display';
import { coverFor, formatDateShort, formatKg, formatMoney, KIND_LABEL, TRIP_STATUS_LABEL } from '@/components/listing/format';
import { SaveButton } from '@/components/profile/SaveButton';
import { Badge } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

/** `savable` puts the heart button on the cover. */
type TripCardProps = { trip: PublicTrip; provider?: ProviderCard; compact?: boolean; showViews?: boolean; savable?: boolean };

/** Dot, thin line, dot. */
export function RouteDots() {
  return (
    <span className="flex min-w-8 flex-1 items-center gap-2" aria-hidden>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
      <span className="h-0.5 flex-1 rounded-full bg-slate-300" />
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
    </span>
  );
}

/** City, line between two dots, city: the route as an object instead of "A → B". */
export function RouteLine({ from, to, className }: { from: string; to: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2 text-[14px] font-semibold leading-5 text-navy', className)} aria-label={`${from} ke ${to}`}>
      <span className="truncate">{from}</span>
      <RouteDots />
      <span className="truncate">{to}</span>
    </div>
  );
}

/** Suitcase, bar and "sisa 5,1 kg": kg left as a small gauge. */
export function KgPill({ left, total, className }: { left: number; total?: number | null; className?: string }) {
  const ratio = total && total > 0 ? Math.max(0.06, Math.min(1, left / total)) : 0.5;
  return (
    <span className={cn('num inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-navy', className)}>
      <Briefcase className="h-3.5 w-3.5 fill-teal-700 text-teal-700" aria-hidden />
      <span className="h-1.5 w-7 shrink-0 overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <span className="block h-full rounded-full bg-teal-500" style={{ width: `${ratio * 100}%` }} />
      </span>
      sisa {formatKg(left)}
    </span>
  );
}

/**
 * A trip: cover with date and kind chips, route, deadline, kg left, provider and price. The card links to /t/<code>,
 * its provider row to /p/<id>. `compact` is the small card of the home page: cover on the left on phones, on top from md up.
 */
export function TripCard({ compact, ...props }: TripCardProps) {
  if (!compact) return <StackedCard {...props} />;
  return (
    <>
      <RowCard {...props} />
      <StackedCard {...props} compact className="max-md:hidden" />
    </>
  );
}

function CardPrice({ trip, compact }: { trip: PublicTrip; compact?: boolean }) {
  const cheapest = trip.items.length ? Math.min(...trip.items.map((i) => i.price)) : null;
  const amount = cn('num font-bold', compact ? 'text-sm' : 'text-base');
  if (trip.kind === 'bagasi')
    return (
      <>
        <span className={amount}>{formatMoney(trip.pricePerKg, trip.currency)}</span>
        <span className="text-xs font-medium">/kg</span>
      </>
    );
  if (cheapest == null) return <span className="text-sm font-semibold">{trip.items.length} barang</span>;
  return (
    <>
      <span className="text-xs font-medium">mulai </span>
      <span className={amount}>{formatMoney(cheapest, trip.currency)}</span>
    </>
  );
}

const LIFT = 'group relative h-full w-full rounded-3xl bg-white shadow-card transition-[transform,box-shadow] duration-200 ease-snap hover:-translate-y-0.5 hover:shadow-lift has-[a:active]:scale-[0.985]';

function RowCard({ trip }: TripCardProps) {
  return (
    <article className={cn(LIFT, 'flex gap-3 p-3 md:hidden')}>
      <img src={coverFor(trip)} alt="" loading="lazy" className="min-h-[7.25rem] w-24 shrink-0 self-stretch rounded-xl bg-slate-100 object-cover" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex items-center gap-1.5 text-[11px] leading-4 text-slate-500">
          {KIND_LABEL[trip.kind]}
          {trip.featuredUntil && (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-navy">
                <Sparkles className="h-3 w-3" aria-hidden /> Unggulan
              </span>
            </>
          )}
        </p>
        <h3 className="line-clamp-2 text-[14px] font-semibold leading-5 text-navy">
          <Link to="/t/$code" params={{ code: trip.code }} className="after:absolute after:inset-0 focus-visible:outline-none">
            {trip.title}
          </Link>
        </h3>
        <RouteLine from={trip.origin.city} to={trip.destination.city} className="text-[13px]" />
        <p className="num flex flex-wrap items-center gap-x-2.5 whitespace-nowrap text-[11.5px] tracking-tight text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Navigation className="h-2.5 w-2.5 fill-teal-700 text-teal-700" aria-hidden /> Berangkat {formatDateShort(trip.departureDate)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 !stroke-[2.5] text-teal-700" aria-hidden /> Batas {formatDateShort(trip.deadline)}
          </span>
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="whitespace-nowrap text-teal-700"><CardPrice trip={trip} compact /></p>
          {trip.kg && <KgPill left={trip.kg.left} total={trip.totalKg} className="gap-1 px-2 py-0.5 text-[12px]" />}
        </div>
      </div>
    </article>
  );
}

function StackedCard({ trip, provider, compact, showViews, savable, className }: TripCardProps & { className?: string }) {
  return (
    <article className={cn(LIFT, 'flex flex-col overflow-hidden', className)}>
      <div className={cn('relative overflow-hidden bg-slate-100', compact ? 'aspect-[3/2]' : 'aspect-[16/9] max-md:aspect-[2/1]')}>
        <img src={coverFor(trip)} alt="" loading="lazy" className="h-full w-full object-cover" />
        <span className={cn('num absolute inline-flex items-center rounded-full bg-white font-semibold text-teal-700 shadow-sm', compact ? 'left-2 top-2 gap-1 px-2 py-1 text-xs' : 'left-3 top-3 gap-1.5 px-3 py-1.5 text-[13px]')}>
          <Clock className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden />
          {formatDateShort(trip.departureDate)}
        </span>
        <span className={cn('absolute inline-flex items-center gap-1 rounded-full bg-white font-semibold text-navy shadow-sm', compact ? 'bottom-2 left-2 px-2 py-1 text-[0.6875rem]' : 'bottom-3 left-3 px-3 py-1.5 text-xs')}>
          {trip.kind === 'bagasi' ? <Plane className="h-3 w-3 text-teal-600" aria-hidden /> : <ShoppingBag className="h-3 w-3 text-teal-600" aria-hidden />}
          {KIND_LABEL[trip.kind]}
        </span>
        {trip.featuredUntil && (
          <span className={cn('absolute inline-flex items-center gap-1 rounded-full bg-deep font-semibold text-snow shadow-sm', compact ? 'bottom-2 right-2 px-2 py-1 text-[0.6875rem]' : 'bottom-3 right-3 px-3 py-1.5 text-xs')}>
            <Sparkles className="h-3 w-3" aria-hidden /> Unggulan
          </span>
        )}
        {savable && <SaveButton tripId={trip.id} className="absolute right-3 top-3 z-10" />}
      </div>
      <div className={cn('flex flex-1 flex-col', compact ? 'gap-2 p-3' : 'gap-2.5 p-4')}>
        {trip.status !== 'open' && (
          <Badge tone="muted" className="self-start">
            {TRIP_STATUS_LABEL[trip.status]}, tidak menerima order
          </Badge>
        )}
        <h3 className={cn('line-clamp-2 font-semibold text-navy', compact ? 'text-sm' : 'text-base')}>
          <Link to="/t/$code" params={{ code: trip.code }} className="after:absolute after:inset-0 focus-visible:outline-none">
            {trip.title}
          </Link>
        </h3>
        <RouteLine from={trip.origin.city} to={trip.destination.city} className={compact ? 'text-xs' : undefined} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden />
            <span className="truncate">
              Batas {formatDateShort(trip.deadline)}
              {showViews && ` · ${trip.viewCount} dilihat`}
            </span>
          </span>
          {trip.kg && <KgPill left={trip.kg.left} total={trip.totalKg} className={compact ? 'px-2 py-0.5 text-[11px]' : undefined} />}
        </div>
        {trip.ticketVerified && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
            <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden /> Tiket terverifikasi
          </span>
        )}
        <div className={cn('mt-auto flex items-center justify-between gap-2', (provider || compact) && 'border-t border-border pt-2.5')}>
          {provider && !compact ? (
            <Link
              to="/p/$id"
              params={{ id: provider.id }}
              aria-label={`Profil ${provider.name}`}
              className="relative z-10 flex min-w-0 items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <Avatar name={provider.name} seed={provider.id} url={provider.avatarUrl} size={32} />
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-[13px] font-semibold text-navy">
                  <span className="truncate">{provider.name}</span>
                  {provider.phoneVerified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-teal-600" role="img" aria-label="Nomor terverifikasi" />}
                </span>
                <span className="flex items-center gap-1 text-xs text-slate-500">
                  {provider.ratingCount ? (
                    <>
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
                      <span className="num">
                        {(provider.rating ?? 0).toFixed(1)} ({provider.ratingCount} rating)
                      </span>
                    </>
                  ) : (
                    'Belum ada rating'
                  )}
                  {provider.promoted && <span className="font-semibold text-navy">· Pilihan</span>}
                </span>
              </span>
            </Link>
          ) : null}
          <p className="shrink-0 text-teal-700"><CardPrice trip={trip} compact={compact} /></p>
        </div>
      </div>
    </article>
  );
}

/** `providers`, when given, is in the same order as `trips`. */
export function TripGrid({ trips, providers, compact, savable, className }: { trips: PublicTrip[]; providers?: ProviderCard[]; compact?: boolean; savable?: boolean; className?: string }) {
  return (
    <ul className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-3', compact && '!grid-cols-1 !gap-3 md:!grid-cols-3 lg:!grid-cols-4', className)}>
      {trips.map((t, i) => (
        <li key={t.id} className="rise flex" style={{ ['--i' as string]: i % 6 }}>
          <TripCard trip={t} provider={providers?.[i]} compact={compact} savable={savable} />
        </li>
      ))}
    </ul>
  );
}

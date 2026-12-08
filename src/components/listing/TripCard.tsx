import { Link } from '@tanstack/react-router';
import { Clock, Plane, ShoppingBag } from 'lucide-react';
import type { PublicTrip } from '@/backend/views';
import { TripBadges } from '@/components/listing/display';
import { cityCode, coverFor, formatDateShort, formatKg, formatMoney, KIND_LABEL } from '@/components/listing/format';
import { cn } from '@/lib/utils';

/** A trip as a boarding pass (ported from the demo's ListingCard). The whole card links to /t/<code>. */
export function TripCard({ trip, compact, showViews }: { trip: PublicTrip; compact?: boolean; showViews?: boolean }) {
  const from = cityCode(trip.origin.city);
  const to = cityCode(trip.destination.city);
  const cheapest = trip.items.length ? Math.min(...trip.items.map((i) => i.price)) : null;
  return (
    <article className="ticket-wrap group relative h-full w-full transition-transform duration-200 ease-spring hover:-translate-y-0.5 has-[a:active]:scale-[0.985]">
      <div className={cn('ticket flex h-full flex-col bg-white', compact ? 'rounded-2xl p-1.5 [--cut:5.875rem] sm:p-2 sm:[--cut:6rem]' : 'rounded-3xl p-3 [--cut:6.75rem]')}>
        <div className={cn('relative overflow-hidden bg-slate-100', compact ? 'aspect-[3/2] rounded-xl' : 'aspect-[4/3] rounded-2xl')}>
          <img src={coverFor(trip)} alt="" loading="lazy" className="h-full w-full object-cover" />
          <span className={cn('num absolute inline-flex items-center rounded-full bg-white font-medium text-teal-700 shadow-sm', compact ? 'left-2 top-2 gap-1 px-2 py-1 text-xs' : 'left-3 top-3 gap-1.5 px-3 py-1.5 text-[13px]')}>
            <Clock className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden />
            {formatDateShort(trip.departureDate)}
          </span>
          <span className={cn('absolute inline-flex items-center gap-1 rounded-full bg-white font-semibold text-navy shadow-sm', compact ? 'bottom-2 left-2 px-2 py-1 text-[0.6875rem]' : 'bottom-3 left-3 px-3 py-1.5 text-xs')}>
            {trip.kind === 'bagasi' ? <Plane className="h-3 w-3 text-teal-600" aria-hidden /> : <ShoppingBag className="h-3 w-3 text-teal-600" aria-hidden />}
            {KIND_LABEL[trip.kind]}
          </span>
        </div>
        <div className={cn('flex-1', compact ? 'px-1 pb-3 pt-2.5' : 'px-1 pb-4 pt-3.5')}>
          <TripBadges featured={!!trip.featuredUntil} ticketVerified={trip.ticketVerified} className="mb-1.5" />
          <h3 className={cn('line-clamp-1 font-semibold text-navy', compact ? 'text-sm' : 'text-base')}>
            <Link to="/t/$code" params={{ code: trip.code }} className="after:absolute after:inset-0 focus-visible:outline-none">
              {trip.title}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-xs text-slate-600">
            Batas {formatDateShort(trip.deadline)}
            {showViews && ` · ${trip.viewCount} dilihat`}
          </p>
        </div>
        <div className={cn('mx-2 flex flex-col justify-center gap-1 border-t-2 border-dashed border-slate-300', compact ? 'h-[5.5rem]' : 'h-[6rem]')}>
          <div className="flex items-center gap-2 text-navy" aria-label={`${trip.origin.city} ke ${trip.destination.city}`}>
            <span className={cn('font-bold tracking-wide', compact ? 'text-lg' : 'text-xl')}>{from}</span>
            <span className="relative flex h-4 flex-1 items-center" aria-hidden>
              <span className="w-full border-t border-dashed border-slate-300" />
              <Plane className="absolute left-1/2 h-4 w-4 -translate-x-1/2 bg-white px-0.5 text-teal-600" />
            </span>
            <span className={cn('font-bold tracking-wide', compact ? 'text-lg' : 'text-xl')}>{to}</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className={cn('truncate text-slate-500', compact ? 'text-[11px]' : 'text-xs')}>
              {trip.origin.city} → {trip.destination.city}
            </span>
            {trip.kg && (
              <span className={cn('num shrink-0 font-semibold text-navy', compact ? 'text-[11px]' : 'text-xs')}>sisa {formatKg(trip.kg.left)}</span>
            )}
          </div>
          <p className={cn('text-teal-700', compact ? 'text-xs' : 'text-sm')}>
            {trip.kind === 'bagasi' ? (
              <>
                <span className={cn('num font-bold', compact ? 'text-sm' : 'text-base')}>{formatMoney(trip.pricePerKg, trip.currency)}</span>/kg
              </>
            ) : cheapest != null ? (
              <>
                mulai <span className={cn('num font-bold', compact ? 'text-sm' : 'text-base')}>{formatMoney(cheapest, trip.currency)}</span>
              </>
            ) : (
              <span className="font-semibold">{trip.items.length} barang</span>
            )}
          </p>
        </div>
      </div>
    </article>
  );
}

export function TripGrid({ trips, compact, className }: { trips: PublicTrip[]; compact?: boolean; className?: string }) {
  return (
    <ul className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-3', compact && '!grid-cols-2 !gap-3 md:!grid-cols-3 lg:!grid-cols-4', className)}>
      {trips.map((t, i) => (
        <li key={t.id} className="rise flex" style={{ ['--i' as string]: i % 6 }}>
          <TripCard trip={t} compact={compact} />
        </li>
      ))}
    </ul>
  );
}

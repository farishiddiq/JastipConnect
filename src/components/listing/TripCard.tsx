import { Link } from '@tanstack/react-router';
import { BadgeCheck, Briefcase, Clock, Navigation, Plane, ShoppingBag, Star } from 'lucide-react';
import type { ProviderCard, PublicTrip } from '@/backend/views';
import { Avatar, TripBadges } from '@/components/listing/display';
import { cityCode, coverFor, formatDateShort, formatKg, formatMoney, KIND_LABEL } from '@/components/listing/format';
import { SaveButton } from '@/components/profile/SaveButton';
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

/** Mobile card: cover with date and kind chips, route, deadline, kg left, provider and price. The card links to /t/<code>, its provider row to /p/<id>. */
function TripCardMobile({ trip, provider, compact, showViews, savable }: TripCardProps) {
  const cheapest = trip.items.length ? Math.min(...trip.items.map((i) => i.price)) : null;
  const price =
    trip.kind === 'bagasi' ? (
      <>
        <span className={cn('num font-bold', compact ? 'text-sm' : 'text-base')}>{formatMoney(trip.pricePerKg, trip.currency)}</span>
        <span className="text-xs font-medium">/kg</span>
      </>
    ) : cheapest != null ? (
      <>
        <span className="text-xs font-medium">mulai </span>
        <span className={cn('num font-bold', compact ? 'text-sm' : 'text-base')}>{formatMoney(cheapest, trip.currency)}</span>
      </>
    ) : (
      <span className="text-sm font-semibold">{trip.items.length} barang</span>
    );
  if (compact)
    return (
      <article className="group relative flex h-full w-full gap-3 md:hidden rounded-3xl bg-white p-3 shadow-card transition-transform duration-200 ease-spring hover:-translate-y-0.5 has-[a:active]:scale-[0.985]">
        <img src={coverFor(trip)} alt="" loading="lazy" className="h-[6.875rem] w-24 shrink-0 self-center rounded-xl bg-slate-100 object-cover" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="truncate text-[14px] font-semibold leading-5 text-navy">
            <Link to="/t/$code" params={{ code: trip.code }} className="after:absolute after:inset-0 focus-visible:outline-none">
              {trip.title}
            </Link>
          </h3>
          <RouteLine from={trip.origin.city} to={trip.destination.city} className="text-[13px]" />
          <p className="num flex items-center gap-x-2.5 whitespace-nowrap text-[11.5px] tracking-tight text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Navigation className="h-2.5 w-2.5 fill-teal-700 text-teal-700" aria-hidden /> Berangkat {formatDateShort(trip.departureDate)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 !stroke-[2.5] text-teal-700" aria-hidden /> Batas {formatDateShort(trip.deadline)}
            </span>
          </p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="whitespace-nowrap text-teal-700">{price}</p>
            {trip.kg && <KgPill left={trip.kg.left} total={trip.totalKg} className="gap-1 px-2 py-0.5 text-[12px]" />}
          </div>
        </div>
      </article>
    );
  return (
    <article className="group relative h-full w-full overflow-hidden md:hidden rounded-3xl bg-white shadow-card transition-transform duration-200 ease-spring hover:-translate-y-0.5 has-[a:active]:scale-[0.985]">
      <div className={cn('relative overflow-hidden bg-slate-100', compact ? 'aspect-[3/2]' : 'aspect-[16/9]')}>
        <img src={coverFor(trip)} alt="" loading="lazy" className="h-full w-full object-cover" />
        <span className={cn('num absolute inline-flex items-center rounded-full bg-white font-semibold text-teal-700 shadow-sm', compact ? 'left-2 top-2 gap-1 px-2 py-1 text-xs' : 'left-3 top-3 gap-1.5 px-3 py-1.5 text-[13px]')}>
          <Clock className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden />
          {formatDateShort(trip.departureDate)}
        </span>
        <span className={cn('absolute inline-flex items-center gap-1 rounded-full bg-white font-semibold text-navy shadow-sm', compact ? 'bottom-2 left-2 px-2 py-1 text-[0.6875rem]' : 'bottom-3 left-3 px-3 py-1.5 text-xs')}>
          {trip.kind === 'bagasi' ? <Plane className="h-3 w-3 text-teal-600" aria-hidden /> : <ShoppingBag className="h-3 w-3 text-teal-600" aria-hidden />}
          {KIND_LABEL[trip.kind]}
        </span>
        {savable && <SaveButton tripId={trip.id} className="absolute right-3 top-3 z-10" />}
      </div>
      <div className={cn('flex flex-col', compact ? 'gap-2 p-3' : 'gap-2.5 p-4')}>
        <TripBadges featured={!!trip.featuredUntil} ticketVerified={trip.ticketVerified} />
        <h3 className={cn('line-clamp-2 font-semibold text-navy', compact ? 'text-sm' : 'text-base')}>
          <Link to="/t/$code" params={{ code: trip.code }} className="after:absolute after:inset-0 focus-visible:outline-none">
            {trip.title}
          </Link>
        </h3>
        <RouteLine from={trip.origin.city} to={trip.destination.city} className={compact ? 'text-xs' : undefined} />
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden />
            <span className="truncate">
              Batas {formatDateShort(trip.deadline)}
              {showViews && ` · ${trip.viewCount} dilihat`}
            </span>
          </span>
          {trip.kg && <KgPill left={trip.kg.left} total={trip.totalKg} className={compact ? 'px-2 py-0.5 text-[11px]' : undefined} />}
        </div>
        {(provider || compact) && <div className="border-t border-border" />}
        <div className="flex items-center justify-between gap-2">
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
                </span>
              </span>
            </Link>
          ) : null}
          <p className="shrink-0 text-teal-700">{price}</p>
        </div>
      </div>
    </article>
  );
}

/** Desktop card (unchanged boarding pass). */
function TripCardDesktop({ trip, provider, compact, showViews, savable }: TripCardProps) {
  const from = cityCode(trip.origin.city);
  const to = cityCode(trip.destination.city);
  const cheapest = trip.items.length ? Math.min(...trip.items.map((i) => i.price)) : null;
  return (
    <article className="ticket-wrap max-md:hidden group relative h-full w-full transition-transform duration-200 ease-spring hover:-translate-y-0.5 has-[a:active]:scale-[0.985]">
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
          {savable && <SaveButton tripId={trip.id} className="absolute right-3 top-3 z-10" />}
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
          {provider && (
            <Link
              to="/p/$id"
              params={{ id: provider.id }}
              aria-label={`Profil ${provider.name}`}
              className="relative z-10 mt-2.5 flex items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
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
                </span>
              </span>
            </Link>
          )}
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

/** Phone shows the redesigned card, md and up keeps the boarding pass. */
export function TripCard(props: TripCardProps) {
  return (
    <>
      <TripCardMobile {...props} />
      <TripCardDesktop {...props} />
    </>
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

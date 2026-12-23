import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Crown } from 'lucide-react';
import { myPlanFn } from '@/backend/plans/functions';
import { formatDate } from '@/components/layout/format';
import { cn } from '@/lib/utils';

export const usePlan = () => useQuery({ queryKey: ['my-plan', null], queryFn: () => myPlanFn({ data: {} }) });

/**
 * A provider's plan in one line, with the way to the pricing page, or to the statistics with Pro. Amber when the next trip needs a slot or Pro. Renders
 * nothing while the `paidPlansEnabled` setting is off.
 */
export function PlanStrip({ className }: { className?: string }) {
  const p = usePlan().data;
  if (!p?.enabled) return null;
  const full = !p.proUntil && p.openFreeTrips >= p.freeActiveTrips && p.credits === 0;
  const state = p.proUntil
    ? 'Trip aktif tanpa batas'
    : full
      ? `${p.freeActiveTrips} trip gratis terpakai. Trip berikutnya butuh slot atau Pro`
      : [`${Math.min(p.openFreeTrips, p.freeActiveTrips)} dari ${p.freeActiveTrips} trip gratis terpakai`, p.credits > 0 && `${p.credits} slot`].filter(Boolean).join(' · ');
  return (
    <Link
      to={p.proUntil ? '/statistik' : '/harga'}
      className={cn(
        'group flex min-h-14 items-center gap-3 rounded-2xl px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500',
        full ? 'bg-warn-50 text-warn-700' : 'bg-white text-slate-600 shadow-card',
        className,
      )}
    >
      <Crown className={cn('h-5 w-5 shrink-0', full ? 'text-warn-700' : 'text-teal-700')} aria-hidden />
      <span className="min-w-0 flex-1 leading-snug">
        <span className={cn('font-semibold', !full && 'text-navy')}>{p.proUntil ? `Pro sampai ${formatDate(p.proUntil)}` : 'Paket gratis'}</span>
        <span className="block text-[13px]">
          {state}
          {p.promotedUntil && ` · Pilihan sampai ${formatDate(p.promotedUntil)}`}
        </span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-teal-700">
        {p.proUntil ? 'Lihat statistik' : 'Lihat paket'} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}

import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Crown, Layers, Megaphone, Sparkles } from 'lucide-react';
import { myPlanFn } from '@/backend/plans/functions';
import { formatDate } from '@/components/layout/format';
import { Card } from '@/components/ui/misc';
import type { PlanKind } from '@/lib/domain/plans';
import { cn } from '@/lib/utils';
import { CheckoutDialog } from './Checkout';

/**
 * A provider's plan state and the upgrades for one trip (kept paid plans). Renders nothing while the
 * `paidPlansEnabled` setting is off, so it can be mounted anywhere (Trip saya, the trip page for its owner).
 */
export function PromotePanel({ tripId, className }: { tripId: string; className?: string }) {
  const q = useQuery({ queryKey: ['my-plan', tripId], queryFn: () => myPlanFn({ data: { tripId } }) });
  const [buying, setBuying] = React.useState<PlanKind | null>(null);
  const p = q.data;
  if (!p?.enabled) return null;
  const atLimit = !p.proUntil && p.openFreeTrips >= p.freeActiveTrips;
  return (
    <Card className={cn('overflow-hidden md:grid md:grid-cols-[16rem_1fr] md:grid-rows-[1fr_auto]', className)}>
      <div className="bg-navy p-4 text-white md:row-span-2 md:p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-300">Paket Anda</p>
        <p className="mt-1 font-bold">{p.proUntil ? `Jastiper Pro sampai ${formatDate(p.proUntil)}` : 'Gratis'}</p>
        <p className="mt-0.5 text-[13px] text-white/75">
          {p.featuredUntil ? `Trip ini unggulan sampai ${formatDate(p.featuredUntil)}. ` : ''}
          {p.proUntil ? 'Trip aktif tanpa batas.' : `${Math.min(p.openFreeTrips, p.freeActiveTrips)}/${p.freeActiveTrips} trip aktif gratis · ${p.credits} slot tersisa`}
        </p>
        {atLimit && p.credits === 0 && <p className="mt-2 rounded-lg bg-amber-400/20 px-2.5 py-1.5 text-[13px] text-amber-100">Trip berikutnya butuh slot listing atau Pro.</p>}
      </div>
      <ul className="space-y-1 p-2 md:grid md:grid-cols-2 md:gap-1 md:space-y-0">
        <Row icon={<Sparkles />} title={p.featuredUntil ? 'Perpanjang boost' : 'Boost trip ini'} sub="Rp25.000 · teratas 7 hari" onClick={() => setBuying('boost')} />
        <Row icon={<Layers />} title="Slot listing" sub="Rp50.000/listing · atau 5 slot Rp200.000" onClick={() => setBuying('nff_single')} />
        {!p.proUntil && <Row icon={<Crown />} title="Jastiper Pro" sub="Rp99.000/bulan · tanpa batas trip" onClick={() => setBuying('pro')} />}
        <Row icon={<Megaphone />} title={p.promotedUntil ? `Promoted s/d ${formatDate(p.promotedUntil)}` : 'Promoted jastiper'} sub="Rp150.000/bulan · tampil di beranda" onClick={() => setBuying('promoted')} />
      </ul>
      <p className="px-4 pb-3 text-xs text-slate-500">
        <Link to="/harga" className="font-semibold text-teal-700 hover:underline">
          Bandingkan semua paket
        </Link>
      </p>
      {buying && <CheckoutDialog kind={buying} tripId={buying === 'boost' ? tripId : undefined} onClose={() => setBuying(null)} />}
    </Card>
  );
}

function Row({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 [&>span:first-child_svg]:h-4 [&>span:first-child_svg]:w-4"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">{icon}</span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-navy">{title}</span>
          <span className="block text-xs text-slate-500">{sub}</span>
        </span>
      </button>
    </li>
  );
}

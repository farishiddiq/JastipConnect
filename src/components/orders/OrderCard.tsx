import { Link } from '@tanstack/react-router';
import { ArrowRight, Briefcase, Hourglass, ShoppingBag } from 'lucide-react';
import type { myOrdersFn } from '@/backend/orders/functions';
import { Avatar } from '@/components/listing/display';
import { formatDateShort, formatKg, formatMoney } from '@/components/listing/format';
import { OrderStatusBadge } from '@/components/orders/parts';
import { orderTask, type Side } from '@/components/orders/task';
import { isOpen } from '@/lib/domain/orders';
import { cn } from '@/lib/utils';

export type OrderRow = Awaited<ReturnType<typeof myOrdersFn>>[number];

const dayOf = (at: Date | string) => {
  const d = new Date(at);
  return formatDateShort(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
};

/**
 * One order in a list: who or what it is, where it stands, and in the foot what happens next with the amount. The foot is
 * amber with an arrow when the reader has to act, and plain when somebody else does.
 */
export function OrderCard({ order: o, side, className }: { order: OrderRow; side: Side; className?: string }) {
  const task = orderTask(o, side);
  const what = o.kind === 'bagasi' ? formatKg(o.actualKg ?? o.declaredKg) : `${o.itemTitle ?? 'Barang'} × ${o.quantity}`;
  return (
    <Link
      to="/orders/$id"
      params={{ id: o.id }}
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-card transition-[transform,box-shadow] duration-200 ease-snap hover:shadow-lift active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500',
        className,
      )}
    >
      <span className="flex flex-1 items-start gap-3 p-4">
        {side === 'provider' ? (
          <Avatar name={o.buyerName} size={40} />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700" aria-hidden>
            {o.kind === 'bagasi' ? <Briefcase className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="line-clamp-2 font-semibold leading-snug text-navy">{side === 'provider' ? o.buyerName : o.tripTitle}</span>
            <OrderStatusBadge status={o.status} className="shrink-0" />
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-slate-500">
            {what} · {side === 'provider' ? o.tripTitle : o.providerName}
          </span>
        </span>
      </span>
      <span className={cn('flex min-h-11 items-center gap-2 px-4 py-2 text-[13px]', task?.mine ? 'bg-warn-50 text-warn-700' : 'border-t border-border text-slate-600')}>
        {task?.mine ? (
          <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
        ) : (
          task && <Hourglass className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        )}
        <span className={cn('min-w-0 flex-1', task?.mine && 'font-semibold')}>{task?.text ?? (isOpen(o.status) ? '' : `Berakhir ${dayOf(o.updatedAt)}`)}</span>
        <span className="num shrink-0 text-sm font-bold text-navy">{formatMoney(o.amountDue, o.currency)}</span>
      </span>
    </Link>
  );
}

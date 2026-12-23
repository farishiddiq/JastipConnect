import { Check } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/misc';
import { formatDateTime } from '@/components/listing/format';
import { STATUS_LABEL, STEPS, type OrderStatus, type PaymentStatus, type TripKind } from '@/lib/domain/orders';
import { cn } from '@/lib/utils';

const TONE: Record<OrderStatus, BadgeTone> = {
  requested: 'amber',
  accepted: 'teal',
  dropped_off: 'teal',
  weighed: 'teal',
  bought: 'teal',
  shipped: 'teal',
  delivered: 'green',
  declined: 'red',
  cancelled: 'muted',
  expired: 'muted',
};

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <Badge tone={TONE[status]} className={className}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function PaymentBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  return <Badge tone={status === 'paid' ? 'green' : 'amber'} className={className}>{status === 'paid' ? 'Lunas' : 'Belum bayar'}</Badge>;
}

/** Status timeline per kind (backlog 4.2): the main line with the time each step was reached. */
export function OrderTimeline({ kind, status, events }: { kind: TripKind; status: OrderStatus; events: { type: string; at: Date | string }[] }) {
  const steps = STEPS[kind];
  const at = (s: string) => events.filter((e) => e.type === s).at(-1)?.at;
  const offLine = !steps.includes(status);
  const reached = offLine ? -1 : steps.indexOf(status);
  return (
    <div>
      {offLine && (
        <p className="mb-3 text-sm font-semibold text-navy">
          {STATUS_LABEL[status]}
          {at(status === 'cancelled' ? 'cancelled' : status) && <span className="ml-2 font-normal text-slate-500">{formatDateTime(at(status)!)}</span>}
        </p>
      )}
      <ol className="grid gap-0 md:auto-cols-fr md:grid-flow-col" aria-label="Status order">
        {steps.map((s, i) => {
          const done = i <= reached;
          const current = i === reached;
          const t = at(s);
          return (
            <li key={s} className="relative flex gap-3 pb-4 last:pb-0 md:flex-col md:gap-2 md:pb-0 md:pr-2" aria-current={current ? 'step' : undefined}>
              {i < steps.length - 1 && <span className={cn('absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5 md:left-7 md:right-1 md:top-[11px] md:h-0.5 md:w-auto md:rounded-full', i < reached ? 'bg-teal-500' : 'bg-slate-200')} aria-hidden />}
              <span
                className={cn(
                  'relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  done ? 'bg-teal-500 text-deep' : 'bg-slate-200 text-slate-500',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
              </span>
              <span className="min-w-0 pt-0.5">
                <span className={cn('block text-sm', done ? 'font-semibold text-navy' : 'text-slate-500')}>
                  {STATUS_LABEL[s]}
                  <span className="sr-only">{done ? ' (selesai)' : ' (belum)'}</span>
                </span>
                {t && done && <span className="block text-xs text-slate-500">{formatDateTime(t)}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

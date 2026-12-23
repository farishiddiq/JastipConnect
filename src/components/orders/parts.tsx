import { Check } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/misc';
import { formatDateTime } from '@/components/listing/format';
import { STATUS_LABEL, STEPS, type OrderStatus, type PaymentStatus, type TripKind } from '@/lib/domain/orders';
import { cn } from '@/lib/utils';

const TONE: Record<OrderStatus, BadgeTone> = {
  requested: 'amber',
  accepted: 'neutral',
  dropped_off: 'neutral',
  weighed: 'neutral',
  bought: 'neutral',
  shipped: 'neutral',
  delivered: 'teal',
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

/** `due`: the payment should have been made by now, so an unpaid order stands out. */
export function PaymentBadge({ status, due, className }: { status: PaymentStatus; due?: boolean; className?: string }) {
  return (
    <Badge tone={status === 'paid' ? 'teal' : due ? 'amber' : 'muted'} className={className}>
      {status === 'paid' ? 'Lunas' : 'Belum bayar'}
    </Badge>
  );
}

/** Status timeline per kind (backlog 4.2): the main line with the time each step was reached. */
export function OrderTimeline({ kind, status, events }: { kind: TripKind; status: OrderStatus; events: { type: string; at: Date | string }[] }) {
  const steps = STEPS[kind];
  const at = (s: string) => events.filter((e) => e.type === s).at(-1)?.at;
  const reached = steps.indexOf(status);
  return (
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
  );
}

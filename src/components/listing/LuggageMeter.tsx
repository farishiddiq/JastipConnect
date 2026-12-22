import * as React from 'react';
import { Briefcase } from 'lucide-react';
import { formatKg } from '@/components/listing/format';
import { cn } from '@/lib/utils';

/**
 * Live kg left (backlog 3.1): a suitcase tile, the kilos left, a bar that fills as kilos are taken and three
 * tiles (total, accepted, held). Taken = accepted + held by pending requests.
 */
export function LuggageMeter({ total, accepted, held, className }: { total: number; accepted: number; held: number; className?: string }) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const taken = accepted + held;
  const left = Math.max(0, Math.round((total - taken) * 10) / 10);
  const ratio = total > 0 ? Math.min(1, taken / total) : 0;

  return (
    <div className={cn('rounded-3xl bg-white p-4 shadow-card', className)}>
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
          <Briefcase className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="num text-2xl font-bold leading-tight text-navy" data-testid="kg-left">
            {formatKg(left)} <span className="text-sm font-medium text-slate-600">tersisa</span>
          </p>
          <p className="num text-[13px] text-slate-500">dari {formatKg(total)}</p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <div className="h-full rounded-full bg-teal-500 transition-[width] duration-1000 ease-out" style={{ width: `${on ? ratio * 100 : 0}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {[
          ['Total', total],
          ['Diterima', accepted],
          ['Ditahan', held],
        ].map(([label, v]) => (
          <div key={label as string} className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="num text-sm font-bold text-navy">{formatKg(v as number)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

import * as React from 'react';
import { formatKg } from '@/components/listing/format';
import { cn } from '@/lib/utils';

type Props = { total: number; accepted: number; held: number; plain?: boolean; className?: string };

/**
 * Live kg left (backlog 3.1): a suitcase, the kilos left, a bar with the share that is left and three tiles
 * (total, accepted, held). `plain` (the owner's view) leaves the suitcase out. Taken = accepted + held by pending requests.
 * From md up the tiles sit next to the kilos instead of under the bar.
 */
export function LuggageMeter({ total, accepted, held, plain, className }: Props) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const taken = accepted + held;
  const left = Math.max(0, Math.round((total - taken) * 10) / 10);
  const ratio = total > 0 ? Math.min(1, left / total) : 0;

  return (
    <div className={cn('rounded-3xl bg-white p-4 shadow-card md:grid md:grid-cols-[1fr_auto] md:items-center md:gap-x-8 md:gap-y-4 md:p-5', className)}>
      <div className="flex items-center gap-3 md:gap-4">
        {!plain && (
          <svg viewBox="8 8 104 96" className="h-[4.6rem] w-20 shrink-0" aria-hidden>
            <path d="M44 28V18a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v10" fill="none" className="stroke-navy" strokeWidth="4" strokeLinecap="round" />
            <rect x="12" y="28" width="96" height="62" rx="12" className="fill-teal-500 stroke-navy" strokeWidth="4" />
            <rect x="34" y="30" width="5" height="58" className="fill-navy/15" />
            <rect x="81" y="30" width="5" height="58" className="fill-navy/15" />
            <circle cx="34" cy="96" r="5" className="fill-navy" />
            <circle cx="86" cy="96" r="5" className="fill-navy" />
          </svg>
        )}
        <div className={cn('min-w-0', plain && 'flex flex-1 items-baseline justify-between gap-3 md:block')}>
          <p className="num text-[1.75rem] font-bold leading-9 text-navy md:text-3xl" data-testid="kg-left">
            {formatKg(left)} <span className="text-base font-normal text-slate-600">tersisa</span>
          </p>
          <p className="num text-[13px] text-slate-600 md:text-sm">dari {formatKg(total)}</p>
        </div>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200 md:order-last md:col-span-2 md:mt-0" aria-hidden>
        <div className="h-full origin-left rounded-full bg-teal-500 transition-transform duration-700 ease-snap" style={{ transform: `scaleX(${on ? ratio : 0})` }} />
      </div>
      <dl className="mt-3.5 grid grid-cols-3 gap-2.5 md:mt-0">
        {[
          ['Total', total],
          ['Diterima', accepted],
          ['Ditahan', held],
        ].map(([label, v]) => (
          <div key={label as string} className="rounded-xl bg-slate-50 px-3 py-2 md:min-w-24 md:px-4 md:py-2.5">
            <dt className="text-[12px] text-slate-500">{label}</dt>
            <dd className="num text-[14px] font-bold text-navy md:text-base">{formatKg(v as number)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

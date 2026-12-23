import * as React from 'react';
import { formatKg } from '@/components/listing/format';
import { cn } from '@/lib/utils';

type Props = { total: number; accepted: number; held: number; plain?: boolean; className?: string };

/**
 * Live kg left (backlog 3.1): a suitcase, the kilos left, a bar with the share that is left and three tiles
 * (total, accepted, held). `plain` (the owner's view) leaves the suitcase out. Taken = accepted + held by pending requests.
 */
function LuggageMeterMobile({ total, accepted, held, plain, className }: Props) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const taken = accepted + held;
  const left = Math.max(0, Math.round((total - taken) * 10) / 10);
  const ratio = total > 0 ? Math.min(1, left / total) : 0;

  return (
    <div className={cn('rounded-3xl bg-white p-4 shadow-card md:hidden', className)}>
      <div className="flex items-center gap-3">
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
        <div className={cn('min-w-0', plain && 'flex flex-1 items-baseline justify-between gap-3')}>
          <p className="num text-[1.75rem] font-bold leading-9 text-navy" data-testid="kg-left-mobile">
            {formatKg(left)} <span className="text-base font-normal text-slate-600">tersisa</span>
          </p>
          <p className="num text-[13px] text-slate-600">dari {formatKg(total)}</p>
        </div>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <div className="h-full rounded-full bg-teal-500 transition-[width] duration-1000 ease-out" style={{ width: `${on ? ratio * 100 : 0}%` }} />
      </div>
      <dl className="mt-3.5 grid grid-cols-3 gap-2.5">
        {[
          ['Total', total],
          ['Diterima', accepted],
          ['Ditahan', held],
        ].map(([label, v]) => (
          <div key={label as string} className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-[12px] text-slate-500">{label}</dt>
            <dd className="num text-[14px] font-bold text-navy">{formatKg(v as number)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LuggageMeterDesktop({ total, accepted, held, className }: Props) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const taken = accepted + held;
  const left = Math.max(0, Math.round((total - taken) * 10) / 10);
  const ratio = total > 0 ? Math.min(1, taken / total) : 0;
  const slots = total <= 30 ? Math.round(total) : 0;
  const used = Math.round(taken);

  return (
    <div className={cn('flex items-center gap-5 max-md:hidden', className)}>
      <svg viewBox="0 0 120 104" className="h-20 w-24 shrink-0 sm:h-24 sm:w-28" aria-hidden>
        <defs>
          <clipPath id="lug-body">
            <rect x="12" y="28" width="96" height="62" rx="12" />
          </clipPath>
        </defs>
        <path d="M44 28V18a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v10" fill="none" className="stroke-navy" strokeWidth="4" strokeLinecap="round" />
        <rect x="12" y="28" width="96" height="62" rx="12" className="fill-slate-100" />
        <g clipPath="url(#lug-body)">
          <rect
            x="12"
            y="28"
            width="96"
            height="62"
            className="fill-teal-500"
            style={{ transformBox: 'fill-box', transformOrigin: 'bottom', transform: `scaleY(${on ? ratio : 0})`, transition: 'transform 1.2s cubic-bezier(0.32, 0.72, 0, 1)' }}
          />
          <rect x="34" y="28" width="5" height="62" className="fill-navy/15" />
          <rect x="81" y="28" width="5" height="62" className="fill-navy/15" />
        </g>
        <rect x="12" y="28" width="96" height="62" rx="12" fill="none" className="stroke-navy" strokeWidth="4" />
        <circle cx="34" cy="96" r="5" className="fill-navy" />
        <circle cx="86" cy="96" r="5" className="fill-navy" />
      </svg>
      <div className="min-w-0">
        <p className="num text-3xl font-bold text-navy sm:text-4xl" data-testid="kg-left">
          {formatKg(left)} <span className="text-base font-medium text-slate-600 sm:text-lg">tersisa</span>
        </p>
        <p className="num mt-1 text-sm text-slate-600">
          dari {formatKg(total)} · {formatKg(accepted)} diterima{held > 0 ? ` · ${formatKg(held)} ditahan` : ''}
        </p>
        {slots > 0 && (
          <div className="mt-3 flex flex-wrap gap-1" aria-hidden>
            {Array.from({ length: slots }, (_, i) => (
              <span key={i} className={cn('h-3 w-3 rounded-[4px] transition-colors duration-500', i < used ? 'bg-navy' : 'bg-slate-200')} style={{ transitionDelay: `${i * 25}ms` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Phone: card with tiles. md and up: the suitcase drawing. */
export function LuggageMeter(props: Props) {
  return (
    <>
      <LuggageMeterMobile {...props} />
      <LuggageMeterDesktop {...props} />
    </>
  );
}

import * as React from 'react';
import { formatKg } from '@/components/listing/format';
import { cn } from '@/lib/utils';

/**
 * Live kg left (backlog 3.1): a suitcase that fills as kilos are taken, plus one slot per kilo up to 30 kg.
 * Taken = accepted + held by pending requests.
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
  const slots = total <= 30 ? Math.round(total) : 0;
  const used = Math.round(taken);

  return (
    <div className={cn('flex items-center gap-5', className)}>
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

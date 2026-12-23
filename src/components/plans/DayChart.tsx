import * as React from 'react';
import type { ProviderStats } from '@/backend/plans/stats';
import { formatDateShort } from '@/components/listing/format';
import { cn } from '@/lib/utils';

type Bar = { from: string; to: string; views: number; requests: number };

/** One bar per day, or per seven days when there are more days than a phone has room for. */
export function toBars(perDay: ProviderStats['perDay']): Bar[] {
  const size = perDay.length > 31 ? 7 : 1;
  const bars: Bar[] = [];
  for (let i = 0; i < perDay.length; i += size) {
    const part = perDay.slice(i, i + size);
    const sum = (k: 'views' | 'requests') => part.reduce((s, d) => s + d[k], 0);
    bars.push({ from: part[0].day, to: part[part.length - 1].day, views: sum('views'), requests: sum('requests') });
  }
  return bars;
}

/** The first round number above `max` that can be halved, so the middle line is a whole number too. */
export function axisTop(max: number): number {
  for (let unit = 1; ; unit *= 10) for (const n of [2, 3, 4, 5, 6, 8, 10]) if (n * unit >= max && (n * unit) % 2 === 0) return n * unit;
}

const span = (b: Bar) => (b.from === b.to ? formatDateShort(b.from) : `${formatDateShort(b.from)} – ${formatDateShort(b.to)}`);

/** Views over time. The chart is for the eye; every number is also in the table under it. */
export function DayChart({ perDay }: { perDay: ProviderStats['perDay'] }) {
  const [active, setActive] = React.useState<number | null>(null);
  const bars = toBars(perDay);
  const top = axisTop(Math.max(...bars.map((b) => b.views)));
  const weekly = bars.length !== perDay.length;
  const on = active == null ? null : bars[active];
  const ticks = bars.length <= 7 ? bars.map((_, i) => i) : [0, Math.floor(bars.length / 2), bars.length - 1];

  return (
    <>
      <div aria-hidden className="flex gap-2 pt-10">
        <div className="num relative h-40 w-7 shrink-0 text-right text-[11px] text-slate-500 md:h-48">
          {[top, top / 2, 0].map((n, i) => (
            <span key={n} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>
              {n}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-40 md:h-48" onPointerLeave={() => setActive(null)}>
            {[0, 50, 100].map((y) => (
              <span key={y} className="absolute inset-x-0 h-px bg-border" style={{ top: `${y}%` }} />
            ))}
            <div className="absolute inset-0 flex">
              {bars.map((b, i) => (
                <div key={b.from} className="flex h-full min-w-0 flex-1 items-end justify-center px-px" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
                  <div className={cn('w-full max-w-6 rounded-t transition-colors', active === i ? 'bg-teal-800' : 'bg-teal-600')} style={{ height: `${(b.views / top) * 100}%` }} />
                </div>
              ))}
            </div>
            {on && (
              <div
                className="num pointer-events-none absolute bottom-full mb-1 whitespace-nowrap rounded-lg bg-navy px-2.5 py-1 text-xs text-white/80"
                // Follows the bar, and stays inside the plot at both ends.
                style={{ left: `${((active! + 0.5) / bars.length) * 100}%`, transform: `translateX(-${((active! + 0.5) / bars.length) * 100}%)` }}
              >
                <b className="text-white">{on.views}</b> dilihat · <b className="text-white">{on.requests}</b> request · {span(on)}
              </div>
            )}
          </div>
          <div className="num relative mt-2 h-4 text-[11px] text-slate-500">
            {ticks.map((i) => (
              <span
                key={i}
                className={cn('absolute whitespace-nowrap', bars.length <= 7 || (i > 0 && i < bars.length - 1) ? '-translate-x-1/2' : i === 0 ? '' : '-translate-x-full')}
                style={{ left: bars.length <= 7 || (i > 0 && i < bars.length - 1) ? `${((i + 0.5) / bars.length) * 100}%` : i === 0 ? 0 : '100%' }}
              >
                {formatDateShort(bars[i].from)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="group mt-3">
        <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-lg text-[13px] font-semibold text-teal-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
          Lihat sebagai tabel
        </summary>
        <div className="max-h-72 overflow-y-auto">
          <table className="num w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs text-slate-500">
              <tr>
                <th className="py-2 font-medium">{weekly ? 'Minggu' : 'Tanggal'}</th>
                <th className="py-2 text-right font-medium">Dilihat</th>
                <th className="py-2 pr-1 text-right font-medium">Request</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-navy">
              {[...bars].reverse().map((b) => (
                <tr key={b.from}>
                  <th scope="row" className="py-2 text-left font-normal">
                    {span(b)}
                  </th>
                  <td className="py-2 text-right">{b.views}</td>
                  <td className="py-2 pr-1 text-right">{b.requests}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

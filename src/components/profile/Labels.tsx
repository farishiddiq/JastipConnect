import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { trustFn } from '@/backend/profile/functions';
import { computeTrust } from '@/lib/domain/trust';
import { cn } from '@/lib/utils';

/** Labels for the signed-in person. A provider as others see them is <ProviderSummary> (listing/display.tsx). */
const pill = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold [&_svg]:size-3.5';

export function PhoneVerifiedLabel({ className }: { className?: string }) {
  return (
    <span className={cn(pill, 'bg-teal-50 text-teal-800', className)} title="Nomor WhatsApp dikonfirmasi dengan kode">
      <BadgeCheck aria-hidden /> Nomor terverifikasi
    </span>
  );
}

/** Trust score (kept): a 0–100 meter with the facts behind it. A help, not a guarantee. */
export function TrustMeter({ userId, className }: { userId: string; className?: string }) {
  const q = useQuery({ queryKey: ['trust', userId], queryFn: () => trustFn({ data: { userId } }) });
  const [open, setOpen] = React.useState(false);
  if (!q.data) return null;
  const t = computeTrust(q.data);
  const tone = t.score >= 75 ? 'bg-teal-500' : t.score >= 50 ? 'bg-teal-400' : t.score >= 25 ? 'bg-amber-400' : 'bg-slate-300';
  return (
    <div className={cn('rounded-2xl bg-slate-50 p-3', className)}>
      <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <ShieldCheck className="h-5 w-5 shrink-0 text-navy" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between text-sm font-semibold text-navy">
            Skor kepercayaan <span className="num">{t.score}/100 · {t.level}</span>
          </span>
          <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-200" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={t.score}>
            <span className={cn('block h-full rounded-full', tone)} style={{ width: `${t.score}%` }} />
          </span>
        </span>
      </button>
      {t.warning && <p className="mt-2 text-[13px] font-medium text-warn-700">{t.warning}</p>}
      {open && (
        <ul className="mt-3 space-y-1 text-[13px] text-slate-600">
          {t.factors.map((f) => (
            <li key={f.label} className="flex justify-between gap-3">
              <span>{f.label}</span>
              <span className="num font-semibold">{f.max ? `${f.points}/${f.max}` : f.points}</span>
            </li>
          ))}
          <li className="pt-1 text-xs text-slate-400">Skor ini hanya bantuan, bukan jaminan.</li>
        </ul>
      )}
    </div>
  );
}

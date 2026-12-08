import * as React from 'react';
import { Plane } from 'lucide-react';
import { cn } from '@/lib/utils';
import './trip-demo.css';

/*
 * Landing hero animation, ported from the demo's stageshow scene without the kit (keep it light: plain React state,
 * CSS transitions on transform and opacity). Played once when in view: a provider's trip shows 15 kg left, a
 * request notification drops in and lands as a row, the provider taps Terima, the kilos roll down to 11 and the
 * meter fills, then the handover receipt arrives with the bill marked Lunas. Reduced motion shows the end state.
 */
type S = { notif: boolean; row: boolean; pressed: boolean; accepted: boolean; receipt: boolean };
const START: S = { notif: false, row: false, pressed: false, accepted: false, receipt: false };
const END: S = { notif: false, row: true, pressed: false, accepted: true, receipt: true };
const CAP = 20;

function useCount(target: number, ms = 900) {
  const [v, setV] = React.useState(target);
  const from = React.useRef(target);
  React.useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setV(a + (target - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function TripDemo({ className }: { className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [s, setS] = React.useState<S>(START);
  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setS(END);
    const timers: number[] = [];
    const play = () => {
      const at = (ms: number, patch: Partial<S>) => timers.push(window.setTimeout(() => setS((p) => ({ ...p, ...patch })), ms));
      at(900, { notif: true });
      at(2600, { notif: false, row: true });
      at(3500, { pressed: true });
      at(3700, { pressed: false, accepted: true });
      at(5000, { receipt: true });
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          play();
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    if (ref.current) io.observe(ref.current);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, []);
  const kg = useCount(s.accepted ? 11 : 15);

  return (
    <div ref={ref} className={cn('jc-demo', className)} role="img" aria-label="Contoh: penyedia menerima request, sisa bagasi berkurang dari 15 ke 11 kg, lalu tagihan lunas.">
      <div className="jc-phone" aria-hidden>
        <div className="jc-screen">
          <div className="jc-island" />
          <div className="jc-head">
            <span className="jc-title">Trip saya</span>
            <span className="jc-avatar">AF</span>
          </div>
          <div className="jc-trip">
            <div className="jc-trip__top">
              <span className="jc-chip">
                <Plane className="h-4 w-4 text-teal-600" /> Bagasi
              </span>
              <span className="jc-bar" style={{ width: 56 }} />
            </div>
            <div className="jc-route">
              RUH <span className="text-teal-500">→</span> CGK
            </div>
            <div className="jc-kg">
              <span className="jc-kg__label">Sisa</span>
              <span className="jc-kg__value">{Math.round(kg)} kg</span>
            </div>
            <div className="jc-meter">
              <span style={{ transform: `scaleX(${(CAP - kg) / CAP})` }} />
            </div>
          </div>
          <div className="jc-list">
            <div className="jc-req" data-show={s.row || undefined}>
              <span className="jc-avatar jc-avatar--sm">AP</span>
              <span className="jc-req__text">
                <span className="jc-req__name">Aisyah</span>
                <span className="jc-req__sub">titip 4 kg</span>
              </span>
              <span className="jc-req__btn" data-on={s.accepted || undefined} data-pressed={s.pressed || undefined}>
                {s.accepted ? 'Diterima' : 'Terima'}
              </span>
            </div>
            {[120, 96].map((w, i) => (
              <div key={i} className="jc-filler">
                <span className="jc-filler__dot" />
                <span className="grid gap-2">
                  <span className="jc-bar" style={{ width: w * 0.55 }} />
                  <span className="jc-bar jc-bar--light" style={{ width: w }} />
                </span>
              </div>
            ))}
          </div>
          <div className="jc-banner" data-show={s.notif || undefined}>
            <span className="jc-banner__icon">JC</span>
            <span>
              <span className="block text-[13px] font-bold">Request baru</span>
              <span className="block text-[12px] text-slate-600">Aisyah ingin titip 4 kg</span>
            </span>
          </div>
        </div>
      </div>
      <div className="jc-receipt" data-show={s.receipt || undefined} aria-hidden>
        <span className="jc-receipt__label">Tagihan</span>
        <span className="jc-receipt__amount">147 SAR</span>
        <span className="jc-receipt__label">4,2 kg ditimbang</span>
        <span className="jc-receipt__paid">Lunas</span>
      </div>
    </div>
  );
}

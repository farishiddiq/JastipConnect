import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { BadgeCheck, Eye, Megaphone, ShieldCheck, Sparkles, Star, Ticket } from 'lucide-react';
import type { ProviderCard as ProviderCardData } from '@/backend/views';
import { Badge, Card } from '@/components/ui/misc';
import { cn, initials, pickBySeed } from '@/lib/utils';

const AVATAR_COLORS = ['bg-teal-100 text-teal-800', 'bg-navy-100 text-navy-700', 'bg-slate-200 text-navy', 'bg-teal-200 text-teal-900'];

export function Avatar({ name, seed, url, size = 40, className }: { name: string; seed?: string; url?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.38) };
  if (url) return <img src={url} alt="" style={style} className={cn('shrink-0 rounded-full object-cover', className)} />;
  return (
    <span
      aria-hidden
      style={style}
      className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold', pickBySeed(seed ?? name, AVATAR_COLORS), className)}
    >
      {initials(name || '?')}
    </span>
  );
}

export function StarRating({ value, size = 16, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} role="img" aria-label={`Rating ${value.toFixed(1)} dari 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} style={{ width: size, height: size }} className={i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'} aria-hidden />
      ))}
    </span>
  );
}

/** Five buttons for 1 to 5 stars, as a radio group. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} bintang`}
          onClick={() => onChange(i)}
          className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <Star className={cn('h-7 w-7', i <= value ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200')} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** `page`: the empty state is the whole page (not found, sign in first), so its title is the page's heading. */
export function EmptyState({ icon, title, description, action, page, className }: { icon?: React.ReactNode; page?: boolean; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center rounded-3xl bg-white px-6 py-10 text-center shadow-card', className)}>
      {icon && <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-navy [&_svg]:h-6 [&_svg]:w-6">{icon}</span>}
      {React.createElement(page ? 'h1' : 'p', { className: 'text-lg font-bold text-navy' }, title)}
      {description && <p className="mt-1 max-w-sm text-sm text-slate-600">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 max-md:mb-4">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] font-bold leading-9 text-navy sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 max-md:has-[>:nth-child(2)]:w-full">{actions}</div>}
    </div>
  );
}

/**
 * Editable text from the product owner (texts table), rendered as text, never HTML: blank lines separate
 * paragraphs, lines starting with "- " are list items.
 */
export function PlainText({ text, className }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className={cn('space-y-2', className)}>
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => l.trimStart().startsWith('- ')))
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => (
                <li key={j}>{l.trimStart().slice(2)}</li>
              ))}
            </ul>
          );
        return (
          <p key={i} className="whitespace-pre-line">
            {b}
          </p>
        );
      })}
    </div>
  );
}

/** One-line safety reminder with a link to the guide (backlog 2.5). The wording is an editable text. */
export function SafetyReminder({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn('flex items-start gap-2 rounded-2xl bg-slate-100 p-3 text-[13px] leading-snug text-slate-700', className)}>
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden />
      <span>
        {text}{' '}
        <Link to="/safety" className="font-semibold text-teal-700 underline-offset-2 hover:underline">
          Panduan aman
        </Link>
      </span>
    </p>
  );
}

/** The three-step how-it-works text next to the Request button (backlog 4.12). Each line is one step. */
export function HowItWorks({ text, className }: { text: string; className?: string }) {
  const steps = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <ol className={cn('grid gap-1.5 text-[13px] text-slate-600', className)} aria-label="Cara kerja">
      {steps.map((s, i) => {
        const m = /^(\d+)[.)]?\s+(.*)$/.exec(s);
        return (
          <li key={i} className="flex items-center gap-2">
            <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-50 text-[11px] font-bold text-teal-800">{m ? m[1] : i + 1}</span>
            {m ? m[2] : s}
          </li>
        );
      })}
    </ol>
  );
}

export function TripBadges({ featured, ticketVerified, className }: { featured?: boolean; ticketVerified?: boolean; className?: string }) {
  if (!featured && !ticketVerified) return null;
  return (
    <span className={cn('flex flex-wrap gap-1.5', className)}>
      {featured && (
        <Badge>
          <Sparkles aria-hidden /> Unggulan
        </Badge>
      )}
      {ticketVerified && (
        <Badge tone="teal">
          <Ticket aria-hidden /> Tiket terverifikasi
        </Badge>
      )}
    </span>
  );
}

export function ViewCount({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('num inline-flex items-center gap-1 text-xs text-slate-500', className)}>
      <Eye className="h-3.5 w-3.5" aria-hidden /> {n} dilihat
    </span>
  );
}

/** A provider as the public sees them: name, city, labels, stars. Never a phone or email (backlog 1.7). */
export function ProviderSummary({ provider, link = true, heading, className }: { provider: ProviderCardData; link?: boolean; heading?: boolean; className?: string }) {
  if (!provider) return null;
  const body = (
    <>
      <div className="flex items-center gap-3">
        <Avatar name={provider.name} seed={provider.id} url={provider.avatarUrl} size={48} />
        <div className="min-w-0">
          {React.createElement(heading ? 'h1' : 'p', { className: cn('truncate font-bold text-navy', heading && 'text-xl') }, provider.name)}
          <p className="text-[13px] text-slate-500">{provider.city ?? 'Penyedia'}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {provider.phoneVerified && (
          <Badge tone="teal">
            <BadgeCheck aria-hidden /> Nomor terverifikasi
          </Badge>
        )}
        {provider.isNew && <Badge>Baru</Badge>}
        {provider.pro && <Badge>Pro</Badge>}
        {provider.promoted && (
          <Badge>
            <Megaphone aria-hidden /> Pilihan
          </Badge>
        )}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-sm">
        {provider.ratingCount ? (
          <>
            <StarRating value={provider.rating ?? 0} size={14} />
            <span className="num font-semibold text-navy">{(provider.rating ?? 0).toFixed(1)}</span>
            <span className="text-slate-500">({provider.ratingCount} rating)</span>
          </>
        ) : (
          <span className="text-slate-500">Belum ada rating</span>
        )}
      </p>
    </>
  );
  return (
    <Card className={cn('p-4', className)}>
      {link ? (
        <Link to="/p/$id" params={{ id: provider.id }} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
          {body}
        </Link>
      ) : (
        body
      )}
    </Card>
  );
}

export function Notice({ children, tone = 'info', className }: { children: React.ReactNode; tone?: 'info' | 'warn'; className?: string }) {
  return (
    <div role={tone === 'warn' ? 'note' : undefined} className={cn('rounded-2xl p-3 text-[13px] leading-snug', tone === 'warn' ? 'bg-warn-50 text-warn-700' : 'bg-teal-50 text-teal-900', className)}>
      {children}
    </div>
  );
}

/** Dates in one card with a round icon each: rows on phones (value on the right), three columns from md up. */
export function FactRows({ rows, className }: { rows: { icon: React.ReactNode; label: string; value: string; sub?: string; highlight?: boolean }[]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-border rounded-3xl bg-white px-4 py-1.5 shadow-card md:grid md:grid-cols-3 md:divide-x md:divide-y-0 md:px-0 md:py-4', className)}>
      {rows.map((r) => (
        <div key={r.label} className="flex min-h-12 items-center gap-3 py-1.5 md:grid md:grid-cols-[auto_1fr] md:content-start md:gap-y-0 md:px-5 md:py-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700 md:row-span-3 md:h-9 md:w-9 md:self-start [&_svg]:h-3.5 [&_svg]:w-3.5 md:[&_svg]:h-4 md:[&_svg]:w-4">{r.icon}</span>
          <div className="min-w-0 flex-1 md:contents">
            <dt className="text-sm text-slate-500 md:col-start-2">{r.label}</dt>
            {r.sub && <dd className={cn('text-[12px] leading-[1.1rem] md:order-2 md:col-start-2 md:mt-0.5 md:text-[13px]', r.highlight ? 'font-semibold text-teal-700' : 'text-slate-500')}>{r.sub}</dd>}
          </div>
          <dd className="num shrink-0 text-base font-bold text-navy md:order-1 md:col-start-2">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One fact with a round icon, for the two-up date strip on order and trip cards. */
export function IconFact({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 px-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span>
      <div>
        <dt className="text-xs text-slate-500">{label}</dt>
        <dd className="num text-sm font-bold text-navy">{value}</dd>
      </div>
    </div>
  );
}

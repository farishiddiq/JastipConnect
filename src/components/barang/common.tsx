/**
 * Small pieces the Barang screens share: the catalog (categories and editable texts from settings), money,
 * category labels, country names, and plain-text rendering of editable texts (never HTML).
 */
import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { catalogFn } from '@/backend/trips/functions';
import type { Category } from '@/lib/domain/categories';
import { Select } from '@/components/ui/form';
import { cn } from '@/lib/utils';

export const CATALOG_KEY = ['catalog'] as const;

/** Categories and texts from settings (backlog 2.2: never fixed in the screens). */
export function useCatalog() {
  return useQuery({ queryKey: CATALOG_KEY, queryFn: () => catalogFn(), staleTime: 60_000 });
}

export type Currency = 'IDR' | 'SAR' | 'AUD';
export type Country = 'SA' | 'ID' | 'AU';

export function formatMoney(amount: number | null | undefined, currency: string): string {
  const n = amount ?? 0;
  const fmt = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: currency === 'IDR' ? 0 : 2 });
  return currency === 'IDR' ? `Rp${fmt.format(n)}` : `${fmt.format(n)} ${currency}`;
}

/** Country bought (backlog 2.2 lists Saudi Arabia and Indonesia; Australia stays for the AU corridor). */
export const COUNTRY_LABEL: Record<Country, string> = { SA: 'Arab Saudi', ID: 'Indonesia', AU: 'Australia' };
export const COUNTRIES = Object.keys(COUNTRY_LABEL) as Country[];

/** True for the "Lainnya" subcategory, where old or unknown items wait until edited (backlog 2.2). */
export const isOther = (subcategory: string) => subcategory.endsWith('.lainnya');

/** "Makanan · Kurma dan buah kering", read from the live list; unknown keys show as Lainnya. */
export function categoryInfo(list: Category[] | undefined, category: string, subcategory: string) {
  const c = list?.find((x) => x.key === category);
  const s = c?.subcategories.find((x) => x.key === subcategory);
  return {
    label: c ? `${c.label} · ${s?.label ?? 'Lainnya'}` : 'Lainnya',
    other: !c || !s || isOther(subcategory),
    customsWarning: !!c?.customsWarning,
  };
}

/** One select for category and subcategory, grouped by category. The value is the subcategory key. */
export function CategorySelect({
  categories,
  value,
  onChange,
  id,
  className,
}: {
  categories: Category[];
  value: string;
  onChange: (pair: { category: string; subcategory: string }) => void;
  id?: string;
  className?: string;
}) {
  return (
    <Select
      id={id}
      className={className}
      value={value}
      onChange={(e) => {
        const sub = e.target.value;
        const cat = categories.find((c) => c.subcategories.some((s) => s.key === sub));
        onChange({ category: cat?.key ?? '', subcategory: cat ? sub : '' });
      }}
    >
      <option value="">Pilih kategori</option>
      {categories.map((c) => (
        <optgroup key={c.key} label={c.label}>
          {c.subcategories.map((s) => (
            <option key={s.key} value={s.key}>
              {c.label} · {s.label}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}

/** Editable text as plain text: blank lines split paragraphs, "- " lines are list items. */
export function PlainText({ text, className }: { text: string | undefined; className?: string }) {
  if (!text) return null;
  const blocks = text.split(/\n\s*\n/);
  return (
    <div className={cn('space-y-2', className)}>
      {blocks.map((b, i) => {
        const lines = b.split('\n').filter((l) => l.trim());
        if (lines.length && lines.every((l) => l.trim().startsWith('- ')))
          return (
            <ul key={i} className="list-disc space-y-0.5 pl-5">
              {lines.map((l, j) => (
                <li key={j}>{l.trim().slice(2)}</li>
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

/** The how-it-works text as numbered steps: each line "1 Request" becomes a step. */
export function Steps({ text }: { text: string | undefined }) {
  const steps = (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.replace(/^\d+[.)]?\s*/, ''));
  if (!steps.length) return null;
  return (
    <ol className="grid gap-2 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[13px] font-medium text-navy">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{i + 1}</span>
          {s}
        </li>
      ))}
    </ol>
  );
}

/** A short notice box. */
export function Notice({ children, tone = 'slate', className }: { children: React.ReactNode; tone?: 'slate' | 'amber'; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-xl px-3.5 py-2.5 text-[13px] leading-snug',
        tone === 'amber' ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-slate-50 text-slate-700',
        className,
      )}
    >
      {children}
    </div>
  );
}

import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { catalogFn } from '@/backend/trips/functions';
import { formatDate } from '@/components/layout/format';
import { TextCards } from './TextBlock';

/** A whole editable text as a page (/syarat, /privasi, /safety), with its version and date (backlog 1.3, 2.5). */
export function TextPage({ title, text }: { title: string; text: { body: string; version: number; updatedAt: Date | string | null } }) {
  return (
    <div className="container max-w-3xl py-8 sm:py-10">
      <h1 className="text-[1.75rem] font-bold leading-tight text-navy sm:text-3xl">{title}</h1>
      <p className="mt-2 w-fit rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-500">
        Versi {text.version}
        {text.updatedAt ? ` · diperbarui ${formatDate(text.updatedAt)}` : ' · teks awal'}
      </p>
      <TextCards body={text.body} className="mt-4 md:mt-5" />
    </div>
  );
}

/** One-line safety reminder with a link to the guide (backlog 2.5). For every listing and request screen. */
export function SafetyReminder({ className }: { className?: string }) {
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => catalogFn() });
  const text = catalog.data?.texts.safety_reminder;
  if (!text) return null;
  return (
    <p className={`flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200 ${className ?? ''}`}>
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        {text}{' '}
        <Link to="/safety" className="font-semibold underline underline-offset-2">
          Panduan aman
        </Link>
      </span>
    </p>
  );
}

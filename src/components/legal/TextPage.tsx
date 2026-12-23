import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { catalogFn } from '@/backend/trips/functions';
import { formatDate } from '@/components/layout/format';
import { TextBlock, TextCards } from './TextBlock';

/** A whole editable text as a page (/syarat, /privasi, /safety), with its version and date (backlog 1.3, 2.5). */
export function TextPage({ title, text }: { title: string; text: { body: string; version: number; updatedAt: Date | string | null } }) {
  return (
    <div className="container max-w-3xl py-8 sm:py-12">
      <h1 className="text-[2rem] font-bold leading-tight text-navy max-md:text-[1.75rem] sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-slate-500 max-md:w-fit max-md:rounded-full max-md:bg-slate-100 max-md:px-2.5 max-md:py-0.5 max-md:text-xs">
        Versi {text.version}
        {text.updatedAt ? ` · diperbarui ${formatDate(text.updatedAt)}` : ' · teks awal'}
      </p>
      <TextBlock body={text.body} className="mt-6 max-md:hidden" />
      <TextCards body={text.body} className="mt-4 md:hidden" />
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

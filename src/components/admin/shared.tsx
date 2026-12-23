import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** Runs an admin action, shows the outcome, and refreshes every admin list. */
export function useAdminAction<I>(fn: (input: I) => Promise<{ ok: boolean }>, done = 'Tersimpan.') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: I) => unwrap(await fn(input)),
    onSuccess: async () => {
      toast.success(done);
      await qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}

/** A plain table. On a phone each row becomes a card with the column names on the left; `dense` keeps it a table there (short numbers). */
export function Table({ head, children, className, dense }: { dense?: boolean; head: React.ReactNode[]; children: React.ReactNode; className?: string }) {
  const labels = head.map((h) => (typeof h === 'string' ? h : ''));
  const rows = React.Children.toArray(children).map((row) =>
    React.isValidElement<{ children?: React.ReactNode }>(row) && row.type === 'tr'
      ? React.cloneElement(
          row,
          undefined,
          React.Children.toArray(row.props.children).map((cell, i) =>
            React.isValidElement<Record<string, unknown>>(cell) && cell.type === 'td' ? React.cloneElement(cell, { 'data-label': labels[i] || undefined }) : cell,
          ),
        )
      : row,
  );
  return (
    <div className={cn('overflow-x-auto rounded-2xl bg-white shadow-card', dense ? 'max-md:overflow-hidden' : 'max-md:overflow-visible max-md:bg-transparent max-md:shadow-none', className)}>
      <table className={cn('w-full min-w-[640px] text-left text-sm max-md:min-w-0', dense ? 'max-md:table-fixed' : 'max-md:block')}>
        <thead className={cn('border-b border-border bg-slate-50 text-xs text-slate-500', dense ? 'max-md:text-[10.5px]' : 'max-md:sr-only')}>
          <tr>
            {head.map((h, i) => (
              <th key={i} className={cn('px-3 py-3 font-semibold md:first:pl-5 md:last:pr-5', dense && 'max-md:px-0 max-md:py-2.5', dense && i === 0 && 'max-md:w-[23%] max-md:pl-3')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          className={cn(
            'divide-y divide-border align-top [&_td]:px-3 [&_td]:py-2.5 md:[&_td]:py-3 md:[&_td:first-child]:pl-5 md:[&_td:last-child]:pr-5',
            dense
              ? 'max-md:[&_td]:px-0 max-md:[&_td]:py-2 max-md:[&_td:first-child]:pl-3 max-md:[&_td:first-child]:pr-2'
              : [
                  'max-md:block max-md:space-y-3 max-md:divide-y-0',
                  'max-md:[&_tr]:block max-md:[&_tr]:rounded-2xl max-md:[&_tr]:bg-white max-md:[&_tr]:px-4 max-md:[&_tr]:py-3 max-md:[&_tr]:shadow-card',
                  'max-md:[&_td]:flex max-md:[&_td]:max-w-none max-md:[&_td]:items-baseline max-md:[&_td]:px-0 max-md:[&_td]:py-1.5',
                  'max-md:[&_td]:before:w-[108px] max-md:[&_td]:before:shrink-0 max-md:[&_td]:before:font-sans max-md:[&_td]:before:text-[13px] max-md:[&_td]:before:font-normal max-md:[&_td]:before:text-slate-500 max-md:[&_td]:before:content-[attr(data-label)]',
                ],
          )}
        >
          {rows}
        </tbody>
      </table>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-card">{children}</p>;
}

/** Asks for a short reason before a moderation action. Returns null when cancelled. */
export function askReason(question: string): string | null {
  const r = window.prompt(question)?.trim();
  return r ? r.slice(0, 300) : null;
}

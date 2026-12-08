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

/** A plain table that scrolls sideways on small screens. */
export function Table({ head, children, className }: { head: React.ReactNode[]; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto rounded-2xl bg-white shadow-card', className)}>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-border bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border align-top [&_td]:px-3 [&_td]:py-2.5">{children}</tbody>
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

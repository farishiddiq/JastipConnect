import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Flag } from 'lucide-react';
import { createReportFn } from '@/backend/reports/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { REPORT_REASONS, REPORT_TARGET_LABEL, type ReportReason, type ReportTarget } from '@/lib/domain/reports';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

/**
 * Report button and dialog (backlog 4.6): on every listing (`trip`), profile (`user`) and request (`order`; a provider
 * reports a buyer from it). After sending it shows the `report_thanks` text exactly as the server returns it.
 */
export function ReportButton({ targetType, targetId, className }: { targetType: ReportTarget; targetId: string; className?: string }) {
  const { user } = useMe();
  const signIn = useSignIn();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState<ReportReason | ''>('');
  const [note, setNote] = React.useState('');
  const [error, setError] = React.useState<string>();
  const send = useMutation({
    mutationFn: async () => unwrap(await createReportFn({ data: { targetType, targetId, reason: reason as ReportReason, note } })),
    onError: (e) => setError(errorMessage(e)),
  });

  function start() {
    if (!user) return signIn({ reason: 'Masuk untuk mengirim laporan.' });
    setReason('');
    setNote('');
    setError(undefined);
    send.reset();
    setOpen(true);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return setError('Pilih alasan laporan.');
    setError(undefined);
    send.mutate();
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={start} className={cn('text-slate-500', className)}>
        <Flag /> Laporkan
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          {send.data ? (
            <>
              <DialogHeader>
                <DialogTitle>Laporan terkirim</DialogTitle>
              </DialogHeader>
              <DialogBody>
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-slate-50 p-5 text-center">
                  <CheckCircle2 className="h-10 w-10 text-teal-600" aria-hidden />
                  <p className="whitespace-pre-line text-[15px] text-navy">{send.data.thanks}</p>
                </div>
              </DialogBody>
              <DialogFooter>
                <Button onClick={() => setOpen(false)}>Tutup</Button>
              </DialogFooter>
            </>
          ) : (
            <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
              <DialogHeader>
                <DialogTitle>Laporkan {REPORT_TARGET_LABEL[targetType]}</DialogTitle>
                <DialogDescription>Laporan dibaca admin. Untuk masalah uang, hubungi juga bank Anda.</DialogDescription>
              </DialogHeader>
              <DialogBody className="space-y-4">
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold text-navy">
                    Alasan<span className="text-red-500">*</span>
                  </legend>
                  <div className="grid gap-2" role="radiogroup">
                    {REPORT_REASONS.map((r) => (
                      <label
                        key={r}
                        className={cn(
                          'flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-3 text-sm transition-colors',
                          reason === r ? 'border-teal-400 bg-teal-50/60 font-semibold' : 'border-border hover:bg-slate-50',
                        )}
                      >
                        <input type="radio" name="report-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="h-4 w-4 accent-teal-600" />
                        {r}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field id="report-note" label="Catatan" hint="Opsional. Ceritakan apa yang terjadi." error={error}>
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
                </Field>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="destructive" disabled={send.isPending}>
                  Kirim laporan
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

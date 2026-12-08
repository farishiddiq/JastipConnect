import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { savePaymentDetailsFn } from '@/backend/profile/functions';
import { formatDateTime } from '@/components/layout/format';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { errorMessage, unwrap } from '@/lib/errors';

/** Bank, account name and number (backlog 1.4). A change after the first applies only after the delay (4.10). */
export function PaymentDetailsForm({
  initial,
  delayHours,
  isChange,
  onSaved,
}: {
  initial?: { bankName: string; accountName: string; accountNumber: string } | null;
  delayHours: number;
  isChange: boolean;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState({ bankName: initial?.bankName ?? '', accountName: initial?.accountName ?? '', accountNumber: initial?.accountNumber ?? '' });
  const [confirming, setConfirming] = React.useState(false);
  const save = useMutation({
    mutationFn: async () => unwrap(await savePaymentDetailsFn({ data: form })),
    onSuccess: (r) => {
      setConfirming(false);
      toast.success(r.immediate ? 'Rekening disimpan.' : `Rekening baru berlaku mulai ${formatDateTime(r.effectiveAt)}.`);
      onSaved();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (isChange && !confirming) return setConfirming(true);
        save.mutate();
      }}
    >
      <Field id="pd-bank" label="Bank" required>
        <Input value={form.bankName} onChange={set('bankName')} placeholder="BCA, BSI, Mandiri, Al Rajhi…" maxLength={80} autoComplete="off" />
      </Field>
      <Field id="pd-name" label="Nama pemilik rekening" required>
        <Input value={form.accountName} onChange={set('accountName')} maxLength={80} autoComplete="off" />
      </Field>
      <Field id="pd-number" label="Nomor rekening (atau IBAN)" required>
        <Input value={form.accountNumber} onChange={set('accountNumber')} inputMode="text" maxLength={40} autoComplete="off" />
      </Field>
      {confirming && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200" role="alert">
          Rekening baru berlaku untuk order baru {delayHours} jam setelah disimpan. Order yang sedang berjalan tetap memakai rekening lama sampai Anda
          konfirmasi. Kami kirim pemberitahuan ke email dan nomor Anda. Tekan Simpan lagi untuk lanjut.
        </p>
      )}
      <Button type="submit" disabled={save.isPending} className="sm:w-fit">
        {confirming ? 'Ya, simpan rekening baru' : 'Simpan rekening'}
      </Button>
    </form>
  );
}

import * as React from 'react';
import { ImagePlus } from 'lucide-react';
import { recordHandoverFn } from '@/backend/orders/functions';
import { formatKg, formatMoney } from '@/components/listing/format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/form';
import { errorMessage, unwrap } from '@/lib/errors';
import { fileToWebpDataUrl } from '@/lib/image';

/**
 * Handover (backlog 3.4): the actual kg and an optional photo. Sets the amount due from the actual weight; can be
 * corrected until shipped, and every change is logged on the server.
 */
export function HandoverDialog({
  orderId,
  declaredKg,
  actualKg,
  pricePerKg,
  currency,
  open,
  onOpenChange,
  onDone,
}: {
  orderId: string;
  declaredKg: number | null;
  actualKg: number | null;
  pricePerKg: number | null;
  currency: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const [kg, setKg] = React.useState(actualKg != null ? String(actualKg) : declaredKg != null ? String(declaredKg) : '');
  const [photo, setPhoto] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const n = Number(kg);
  const diff = kg !== '' && declaredKg != null ? Math.round((n - declaredKg) * 10) / 10 : null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (kg === '' || !(n >= 0)) return setError('Isi berat aktual.');
    setBusy(true);
    setError(null);
    try {
      unwrap(await recordHandoverFn({ data: { orderId, actualKg: n, photo } }));
      onOpenChange(false);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col" noValidate>
          <DialogHeader>
            <DialogTitle>{actualKg != null ? 'Koreksi berat' : 'Timbang titipan'}</DialogTitle>
            <DialogDescription>Perkiraan klien: {formatKg(declaredKg)}. Tagihan mengikuti berat aktual.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field
              id="handover-kg"
              label="Berat aktual (kg)"
              required
              hint={
                kg !== '' && n >= 0
                  ? `Selisih ${diff != null && diff > 0 ? '+' : ''}${formatKg(diff)} · tagihan ${formatMoney(Math.round(n * (pricePerKg ?? 0) * 100) / 100, currency)}`
                  : undefined
              }
            >
              <Input type="number" inputMode="decimal" min={0} step={0.1} value={kg} onChange={(e) => setKg(e.target.value)} autoFocus />
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-semibold text-navy">Foto timbangan (opsional)</p>
              <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-navy focus-within:ring-2 focus-within:ring-teal-500 hover:bg-slate-50">
                <ImagePlus className="h-4 w-4" aria-hidden /> {photo ? 'Ganti foto' : 'Ambil foto'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  capture="environment"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setPhoto(await fileToWebpDataUrl(f).catch(() => null));
                  }}
                />
              </label>
              {photo && <img src={photo} alt="Foto timbangan" className="mt-2 h-32 rounded-xl object-cover" />}
            </div>
            {error && (
              <p role="alert" className="text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy ? 'Menyimpan…' : 'Simpan berat'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

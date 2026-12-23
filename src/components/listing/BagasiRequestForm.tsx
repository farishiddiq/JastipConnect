import * as React from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { createRequestFn } from '@/backend/orders/functions';
import type { PublicTrip } from '@/backend/views';
import { useSignIn } from '@/components/auth/SignIn';
import { SafetyReminder } from '@/components/listing/display';
import { formatKg, formatMoney } from '@/components/listing/format';
import { KgPill, RouteLine } from '@/components/listing/TripCard';
import type { Catalog } from '@/components/listing/useCatalog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** The request being written. It travels with the magic link when the buyer signs up at request (backlog 1.5). */
export type BagasiDraft = {
  kind: 'bagasi';
  tripId: string;
  declaredKg: string;
  contents: string[];
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  note: string;
};

export const emptyDraft = (tripId: string): BagasiDraft => ({
  kind: 'bagasi',
  tripId,
  declaredKg: '',
  contents: [],
  recipientName: '',
  recipientPhone: '',
  recipientAddress: '',
  note: '',
});

/**
 * Bagasi request (backlog 3.2, 2.3, 2.4): declared kg (blocked above kg left), contents from the accepted
 * categories only (others shown disabled with the reason), recipient, note. Signed-out buyers sign up here.
 */
export function BagasiRequestDialog({
  trip,
  catalog,
  initial,
  open,
  onOpenChange,
}: {
  trip: PublicTrip;
  catalog: Catalog;
  initial: BagasiDraft;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { user } = useMe();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [d, setD] = React.useState<BagasiDraft>(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => setD(initial), [initial]);
  // Start from the client's own name and number, as the Barang form does; what was typed stays.
  React.useEffect(() => {
    if (open && user) setD((p) => ({ ...p, recipientName: p.recipientName || user.name, recipientPhone: p.recipientPhone || user.phone || '' }));
  }, [open, initial, user]);

  const left = trip.kg?.left ?? 0;
  const kg = Number(d.declaredKg);
  const kgError = d.declaredKg && (!(kg > 0) ? 'Isi berat lebih dari 0.' : kg > left ? `Sisa bagasi hanya ${formatKg(left)}.` : null);
  const set = (patch: Partial<BagasiDraft>) => setD((p) => ({ ...p, ...patch }));
  const toggle = (key: string) => set({ contents: d.contents.includes(key) ? d.contents.filter((c) => c !== key) : [...d.contents, key] });
  const accepts = (key: string) => trip.acceptedCategories.includes(key);
  const categories = [...catalog.categories].sort((a, b) => Number(accepts(b.key)) - Number(accepts(a.key)));
  const estimate = kg > 0 && !kgError ? Math.round(kg * (trip.pricePerKg ?? 0) * 100) / 100 : null;
  const customs = catalog.categories.filter((c) => c.customsWarning && d.contents.includes(c.key));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!(kg > 0) || kg > left) return setError(kgError || 'Isi berat titipan.');
    if (!d.contents.length) return setError('Pilih isi titipan.');
    if (!user) {
      onOpenChange(false);
      signIn({
        askContact: true,
        draft: d,
        next: `/t/${trip.code}`,
        title: 'Masuk untuk mengirim request',
        reason: 'Kami kirim link masuk. Request Anda tersimpan dan terbuka lagi setelah masuk.',
      });
      return;
    }
    setBusy(true);
    try {
      const r = unwrap(
        await createRequestFn({
          data: {
            kind: 'bagasi',
            tripId: trip.id,
            declaredKg: kg,
            contents: d.contents,
            recipientName: d.recipientName,
            recipientPhone: d.recipientPhone,
            recipientAddress: d.recipientAddress,
            note: d.note || null,
          },
        }),
      );
      toast.success('Request terkirim', { description: `Kg ditahan ${catalog.holdHours} jam sambil menunggu jawaban penyedia.` });
      await qc.invalidateQueries({ queryKey: ['orders'] });
      onOpenChange(false);
      navigate({ to: '/orders/$id', params: { id: r.orderId } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <DialogHeader>
            <DialogTitle>Request titip bagasi</DialogTitle>
            <DialogDescription className="sr-only">
              {trip.origin.city} → {trip.destination.city} · {formatMoney(trip.pricePerKg, trip.currency)}/kg · sisa {formatKg(left)}
            </DialogDescription>
            <div className="mt-3 space-y-2 max-sm:-mr-9" aria-hidden>
              <RouteLine from={trip.origin.city} to={trip.destination.city} />
              <div className="flex items-center justify-between gap-2">
                <span className="num text-sm text-slate-600">{formatMoney(trip.pricePerKg, trip.currency)}/kg</span>
                <KgPill left={left} total={trip.totalKg} />
              </div>
            </div>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field id="req-kg" label="Perkiraan berat (kg)" required error={kgError || undefined} hint={kg > 0 && !kgError ? 'Tagihan akhir mengikuti berat saat ditimbang.' : `Maksimal ${formatKg(left)}.`}>
              <Input type="number" inputMode="decimal" min={0.1} step={0.1} max={left} value={d.declaredKg} onChange={(e) => set({ declaredKg: e.target.value })} required />
            </Field>

            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold text-navy">
                Isi titipan<span className="ml-0.5 text-red-500" aria-hidden>*</span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((c) => {
                  const accepted = accepts(c.key);
                  const on = d.contents.includes(c.key);
                  return (
                    <label
                      key={c.key}
                      className={cn(
                        'flex min-h-[44px] items-start gap-2.5 rounded-xl border p-3 text-sm',
                        accepted ? 'cursor-pointer border-border bg-white' : 'cursor-not-allowed border-dashed border-slate-300 bg-slate-50 text-slate-500',
                        on && 'border-teal-500 ring-1 ring-teal-500',
                      )}
                    >
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-teal-600" checked={on} disabled={!accepted} onChange={() => toggle(c.key)} aria-describedby={accepted ? undefined : `why-${c.key}`} />
                      <span>
                        <span className="font-semibold">{c.label}</span>
                        {!accepted && (
                          <span id={`why-${c.key}`} className="block text-xs">
                            Tidak diterima di trip ini.
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {customs.length > 0 && (
              <p className="flex gap-2 rounded-2xl bg-warn-50 p-3 text-[13px] text-warn-700" role="note">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  <b>{customs.map((c) => c.label).join(', ')}:</b> {catalog.texts.customs_warning}{' '}
                  <Link to="/safety" className="font-semibold underline">
                    Panduan aman
                  </Link>
                </span>
              </p>
            )}

            <Field id="req-rname" label="Nama penerima" required>
              <Input autoComplete="name" maxLength={80} value={d.recipientName} onChange={(e) => set({ recipientName: e.target.value })} required />
            </Field>
            <Field id="req-rphone" label="Nomor HP penerima" required hint="Contoh: +62 812 3456 7890">
              <Input type="tel" autoComplete="tel" maxLength={32} value={d.recipientPhone} onChange={(e) => set({ recipientPhone: e.target.value })} required />
            </Field>
            <Field id="req-raddr" label="Alamat penerima" required>
              <Textarea autoComplete="street-address" maxLength={500} value={d.recipientAddress} onChange={(e) => set({ recipientAddress: e.target.value })} required className="min-h-[72px]" />
            </Field>
            <Field id="req-note" label="Catatan untuk penyedia">
              <Textarea maxLength={1000} value={d.note} onChange={(e) => set({ note: e.target.value })} className="min-h-[72px]" />
            </Field>
            <SafetyReminder text={catalog.texts.safety_reminder} />
            {error && (
              <p role="alert" className="text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row items-center justify-between gap-4 sm:justify-between">
            <p className="shrink-0 text-navy empty:hidden" aria-live="polite">
              {estimate != null && (
                <>
                  <span className="block text-xs text-slate-500">Perkiraan</span>
                  <span className="num text-lg font-bold">{formatMoney(estimate, trip.currency)}</span>
                </>
              )}
            </p>
            <Button type="submit" className="ml-auto max-sm:flex-1" disabled={busy || left <= 0}>
              {busy ? 'Mengirim…' : user ? 'Kirim request' : 'Lanjut: masuk dan kirim'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

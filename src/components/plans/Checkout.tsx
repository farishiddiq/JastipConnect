import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, FlaskConical, Landmark, Loader2, QrCode } from 'lucide-react';
import { myPlanFn, purchasePlanFn } from '@/backend/plans/functions';
import { formatDate, formatIdr } from '@/components/layout/format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/form';
import { Badge } from '@/components/ui/misc';
import { PAYMENT_METHODS, PLANS, type PaymentMethod, type PlanKind } from '@/lib/domain/plans';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

const METHOD_ICON: Record<PaymentMethod, React.ElementType> = { qris: QrCode, va: Landmark, card: CreditCard };

/**
 * Simulated checkout (kept; open conflict 1). Labelled as a simulation; nothing is charged. On the live site
 * (no DEMO_MODE) the buy button is disabled until a payment provider exists, and the server refuses too.
 */
export function CheckoutDialog({ kind, tripId, onClose }: { kind: PlanKind; tripId?: string; onClose: () => void }) {
  const plan = PLANS[kind];
  const qc = useQueryClient();
  const state = useQuery({ queryKey: ['my-plan', tripId ?? null], queryFn: () => myPlanFn({ data: { tripId } }) });
  const [listing, setListing] = React.useState(tripId ?? '');
  const [method, setMethod] = React.useState<PaymentMethod>('qris');
  const buy = useMutation({
    mutationFn: async () => unwrap(await purchasePlanFn({ data: { kind, method, tripId: plan.needsListing ? listing : undefined } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['my-plan'] }),
  });
  React.useEffect(() => {
    if (!listing && state.data?.openTrips[0]) setListing(state.data.openTrips[0].id);
  }, [listing, state.data]);
  const live = state.data && !state.data.demoMode;

  return (
    <Dialog open onOpenChange={(o) => !o && !buy.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <Badge tone="amber" className="mb-2 w-fit">
            <FlaskConical /> simulasi — belum ada pembayaran sungguhan
          </Badge>
          <DialogTitle>{buy.data ? `${plan.name} aktif` : `Checkout ${plan.name}`}</DialogTitle>
          <DialogDescription>{buy.data ? 'Tidak ada uang yang ditagih.' : plan.summary}</DialogDescription>
        </DialogHeader>
        {buy.data ? (
          <DialogBody>
            <div className="flex flex-col items-center rounded-2xl bg-teal-50 p-6 text-center">
              <CheckCircle2 className="h-12 w-12 text-teal-600" aria-hidden />
              <p className="mt-2 font-bold text-navy">Berhasil</p>
              <p className="text-sm text-slate-600">
                {buy.data.expiresAt ? `Aktif sampai ${formatDate(buy.data.expiresAt)}.` : buy.data.credits ? `${buy.data.credits} slot listing ditambahkan.` : ''}
              </p>
            </div>
          </DialogBody>
        ) : (
          <DialogBody className="space-y-4">
            {plan.needsListing && (
              <Field id="co-trip" label="Trip yang di-boost" required hint={state.data?.openTrips.length ? undefined : 'Belum ada trip yang sedang buka.'}>
                <Select value={listing} onChange={(e) => setListing(e.target.value)} disabled={!state.data?.openTrips.length}>
                  {state.data?.openTrips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.code})
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold text-navy">Metode pembayaran</legend>
              <div className="grid gap-2">
                {PAYMENT_METHODS.map((m) => {
                  const Icon = METHOD_ICON[m.value];
                  return (
                    <label
                      key={m.value}
                      className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors', method === m.value ? 'border-teal-500 bg-teal-50/60' : 'border-border hover:bg-slate-50')}
                    >
                      <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="accent-teal-600" />
                      <Icon className="h-5 w-5 text-navy" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-navy">{m.label}</span>
                        <span className="block text-xs text-slate-500">{m.hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
              <span className="text-sm text-slate-500">
                Total <span className="text-xs">({plan.unit})</span>
              </span>
              <span className="num text-lg font-extrabold text-navy">{formatIdr(plan.priceIdr)}</span>
            </div>
            {live && <p className="rounded-xl bg-warn-50 px-3 py-2 text-[13px] text-warn-700">Pembayaran belum tersedia. Paket bisa dibeli setelah metode pembayaran resmi dipasang.</p>}
            {buy.error && <p className="text-[13px] font-medium text-red-600" role="alert">{errorMessage(buy.error)}</p>}
          </DialogBody>
        )}
        <DialogFooter>
          {buy.data ? (
            <>
              {kind === 'pro' && (
                <Button asChild variant="outline">
                  <Link to="/statistik" onClick={onClose}>
                    Lihat statistik
                  </Link>
                </Button>
              )}
              <Button variant="accent" onClick={onClose}>
                Selesai
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={onClose} disabled={buy.isPending}>
                Batal
              </Button>
              <Button variant="accent" onClick={() => buy.mutate()} disabled={!state.data || live || buy.isPending || (plan.needsListing && !listing)}>
                {buy.isPending && <Loader2 className="animate-spin" />}
                Bayar {formatIdr(plan.priceIdr)} (simulasi)
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

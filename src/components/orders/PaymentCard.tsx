import * as React from 'react';
import { Copy, ImagePlus, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { setAmountDueFn, setPaidFn, submitPaymentProofFn } from '@/backend/orders/functions';
import type { OrderView } from '@/backend/views';
import { formatMoney } from '@/components/listing/format';
import type { Catalog } from '@/components/listing/useCatalog';
import { PaymentBadge } from '@/components/orders/parts';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/misc';
import { paymentIsDue } from '@/lib/domain/orders';
import { errorMessage, unwrap } from '@/lib/errors';
import { fileToWebpDataUrl } from '@/lib/image';

const CLOSED = ['requested', 'declined', 'cancelled', 'expired'];

/**
 * Payment, recorded only (backlog 4.1): amount due and status; the buyer sees the provider's bank details once
 * accepted and uploads proof; the provider checks their bank and marks paid. The app never moves money.
 */
export function PaymentCard({ view, catalog, onChange }: { view: OrderView; catalog: Catalog; onChange: () => void }) {
  const { order, trip, party } = view;
  const due = paymentIsDue(order.kind, trip.paymentDue, order.status);
  const closed = CLOSED.includes(order.status);
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
            <Wallet className="h-5 w-5 text-teal-700" aria-hidden /> Pembayaran
          </h2>
          <p className="num mt-1 text-2xl font-bold text-navy" data-testid="amount-due">
            {formatMoney(order.amountDue, order.currency)}
          </p>
          <p className="text-[13px] text-slate-500">
            {order.status === 'requested'
              ? 'Perkiraan. Tagihan final setelah penyedia menerima.'
              : due
                ? 'Sudah jatuh tempo.'
                : trip.paymentDue === 'after_shipping'
                  ? 'Dibayar setelah dikirim.'
                  : order.kind === 'bagasi'
                    ? 'Dibayar setelah ditimbang.'
                    : 'Dibayar setelah barang dibeli.'}
          </p>
        </div>
        <PaymentBadge status={order.paymentStatus} />
      </div>

      {party === 'buyer' && !closed && <BuyerPayment view={view} catalog={catalog} onChange={onChange} />}
      {party === 'provider' && <ProviderPayment view={view} catalog={catalog} onChange={onChange} />}
      <p className="mt-4 text-xs text-slate-500">{catalog.texts.no_money_handled}</p>
    </Card>
  );
}

function BuyerPayment({ view, catalog, onChange }: { view: OrderView; catalog: Catalog; onChange: () => void }) {
  const { order, paymentDetails: pd } = view;
  const [image, setImage] = React.useState<string | null>(null);
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!image && !note.trim()) return setError('Unggah bukti atau tulis catatan.');
    setBusy(true);
    setError(null);
    try {
      unwrap(await submitPaymentProofFn({ data: { orderId: order.id, image, note: note || null } }));
      toast.success('Bukti terkirim', { description: 'Penyedia akan mengecek rekeningnya.' });
      setImage(null);
      setNote('');
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-4">
      {pd ? (
        <div className="rounded-2xl bg-slate-100 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rekening penyedia</p>
          <p className="mt-1 font-semibold text-navy">{pd.bankName}</p>
          <p className="text-sm text-slate-700">a.n. {pd.accountName}</p>
          <p className="num flex items-center gap-2 text-lg font-bold text-navy">
            {pd.accountNumber}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Salin nomor rekening"
              onClick={() => navigator.clipboard.writeText(pd.accountNumber).then(() => toast.success('Nomor rekening disalin'), () => {})}
            >
              <Copy />
            </Button>
          </p>
        </div>
      ) : null}
      <p className="rounded-2xl bg-amber-50 p-3 text-[13px] font-medium text-amber-900 ring-1 ring-amber-200">{catalog.texts.payment_note_buyer}</p>
      {order.paymentProofUrl || order.paymentNote ? (
        <div className="text-sm">
          <p className="font-semibold text-navy">Bukti yang Anda kirim</p>
          {order.paymentNote && <p className="mt-1 whitespace-pre-line text-slate-700">{order.paymentNote}</p>}
          {order.paymentProofUrl && (
            <a href={order.paymentProofUrl} target="_blank" rel="noreferrer">
              <img src={order.paymentProofUrl} alt="Bukti transfer" className="mt-2 h-32 rounded-xl object-cover" />
            </a>
          )}
        </div>
      ) : null}
      {order.paymentStatus !== 'paid' && (
        <form onSubmit={send} className="space-y-3">
          <div>
            <p className="mb-1.5 text-sm font-semibold text-navy">{order.paymentProofUrl || order.paymentNote ? 'Kirim bukti lain' : 'Bukti transfer'}</p>
            <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-navy focus-within:ring-2 focus-within:ring-teal-500 hover:bg-slate-50">
              <ImagePlus className="h-4 w-4" aria-hidden /> {image ? 'Ganti gambar' : 'Pilih gambar'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                data-testid="proof-input"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setImage(await fileToWebpDataUrl(f).catch(() => null));
                }}
              />
            </label>
            {image && <img src={image} alt="Pratinjau bukti" className="mt-2 h-24 rounded-xl object-cover" />}
          </div>
          <Field id="proof-note" label="Atau tulis catatan">
            <Textarea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[64px]" placeholder="Misalnya: transfer dari BCA a.n. Aisyah, 12 Des" />
          </Field>
          {error && (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" variant="outline" disabled={busy}>
            {busy ? 'Mengirim…' : 'Kirim bukti bayar'}
          </Button>
        </form>
      )}
    </div>
  );
}

function ProviderPayment({ view, catalog, onChange }: { view: OrderView; catalog: Catalog; onChange: () => void }) {
  const { order } = view;
  const [amount, setAmount] = React.useState(order.amountDue != null ? String(order.amountDue) : '');
  const [busy, setBusy] = React.useState(false);
  const closed = CLOSED.includes(order.status);
  React.useEffect(() => setAmount(order.amountDue != null ? String(order.amountDue) : ''), [order.amountDue]);

  async function run(fn: () => Promise<{ ok: boolean }>, done: string) {
    setBusy(true);
    try {
      unwrap(await fn());
      toast.success(done);
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-4">
      {(order.paymentProofUrl || order.paymentNote) && (
        <div className="rounded-2xl bg-slate-100 p-3 text-sm">
          <p className="font-semibold text-navy">Bukti dari klien</p>
          {order.paymentNote && <p className="mt-1 whitespace-pre-line text-slate-700">{order.paymentNote}</p>}
          {order.paymentProofUrl && (
            <a href={order.paymentProofUrl} target="_blank" rel="noreferrer">
              <img src={order.paymentProofUrl} alt="Bukti transfer dari klien" className="mt-2 h-40 rounded-xl object-cover" />
            </a>
          )}
        </div>
      )}
      {!closed && (
        <>
          <p className="rounded-2xl bg-amber-50 p-3 text-[13px] font-medium text-amber-900 ring-1 ring-amber-200">{catalog.texts.payment_note_provider}</p>
          {order.paymentStatus === 'paid' ? (
            <Button variant="outline" disabled={busy} onClick={() => run(() => setPaidFn({ data: { orderId: order.id, paid: false } }), 'Ditandai belum bayar')}>
              Tandai belum bayar
            </Button>
          ) : (
            <Button disabled={busy} onClick={() => run(() => setPaidFn({ data: { orderId: order.id, paid: true } }), 'Ditandai lunas')}>
              Tandai lunas
            </Button>
          )}
        </>
      )}
      {!['declined', 'cancelled', 'expired'].includes(order.status) && (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(amount);
            if (amount === '' || !(n >= 0)) return toast.error('Isi tagihan yang benar.');
            void run(() => setAmountDueFn({ data: { orderId: order.id, amount: n } }), 'Tagihan disimpan');
          }}
        >
          <Field id="amount-due" label={`Ubah tagihan (${order.currency})`} className="flex-1">
            <Input type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Button type="submit" variant="outline" disabled={busy || amount === String(order.amountDue ?? '')}>
            Simpan
          </Button>
        </form>
      )}
    </div>
  );
}

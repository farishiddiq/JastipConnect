import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Check, Receipt, ShoppingBag, X } from 'lucide-react';
import { toast } from 'sonner';
import { acceptFn, declineFn, markBoughtFn } from '@/backend/orders/functions';
import type { OrderView } from '@/backend/views';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { Field, Input } from '@/components/ui/form';
import { Card } from '@/components/ui/misc';
import { errorMessage, unwrap } from '@/lib/errors';
import { formatMoney } from './common';
import { PhotoField } from './PhotoField';

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (s: string) => Number(s.replace(',', '.'));
const validMoney = (s: string) => s.trim() !== '' && Number.isFinite(num(s)) && num(s) >= 0;

/**
 * The Barang part of the order page (flow steps 3 Confirm and 4 Buy; backlog 3.2):
 * - the item, quantity and price + fee = total, for both sides;
 * - the provider answers a request with one tap, setting the final price and fee, or declines;
 * - the provider marks it bought with a photo of the item and of the receipt;
 * - both see those two photos as proof (served from /media/<id>, private to this order).
 * Returns null for Bagasi orders. `bare` leaves out the card and the note, to sit inside another card.
 */
export function BarangOrderPanel({ view, bare }: { view: OrderView; bare?: boolean }) {
  const { order, item, party } = view;
  if (order.kind !== 'barang') return null;
  const cur = order.currency;
  const accepted = !['requested', 'declined', 'cancelled', 'expired'].includes(order.status);
  const unit = item?.price ?? null;

  const content = (
    <>
      <div className={bare ? 'flex items-center gap-3' : 'flex items-start gap-3'}>
        {item?.imageUrl ? (
          <img src={item.imageUrl} alt={item.title} className="h-20 w-20 shrink-0 rounded-xl object-cover" />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400" aria-hidden>
            <ShoppingBag />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-bold text-navy">{item?.title ?? 'Barang'}</p>
          <p className="text-sm text-slate-600">
            {order.quantity ?? 1} pcs{unit != null ? ` × ${formatMoney(unit, cur)}` : ''}
          </p>
          {order.note && !bare && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">Catatan: {order.note}</p>}
        </div>
      </div>

      <dl className="space-y-1 rounded-xl bg-slate-50 px-4 py-3 text-sm">
        <Row label={accepted ? 'Harga barang' : 'Perkiraan harga barang'} value={formatMoney(order.itemPrice, cur)} />
        {accepted && <Row label="Fee jastip" value={formatMoney(order.fee, cur)} />}
        {accepted && <Row label="Total dibayar ke penyedia" value={formatMoney(order.amountDue, cur)} strong />}
      </dl>

      {party === 'provider' && order.status === 'requested' && <AnswerForm view={view} />}
      {party === 'provider' && order.status === 'accepted' && <BoughtForm view={view} />}
      {party === 'buyer' && order.status === 'accepted' && (
        <p className="text-sm text-slate-600">Penyedia akan membeli barang dan mengirim foto barang serta struk sebagai bukti.</p>
      )}

      {(order.purchasePhotoUrl || order.receiptPhotoUrl) && (
        <div>
          <p className="mb-2 text-sm font-bold text-navy">Bukti pembelian</p>
          <div className="grid grid-cols-2 gap-3">
            {order.purchasePhotoUrl && <Proof url={order.purchasePhotoUrl} label="Foto barang" icon={<Camera />} />}
            {order.receiptPhotoUrl && <Proof url={order.receiptPhotoUrl} label="Struk" icon={<Receipt />} />}
          </div>
        </div>
      )}
    </>
  );
  return bare ? <div className="space-y-3">{content}</div> : <Card className="space-y-4 p-4 sm:p-5">{content}</Card>;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between border-t border-border pt-1.5 font-extrabold text-navy' : 'flex justify-between text-slate-600'}>
      <dt>{label}</dt>
      <dd className={strong ? '' : 'font-semibold text-navy'}>{value}</dd>
    </div>
  );
}

function Proof({ url, label, icon }: { url: string; label: string; icon: React.ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block">
      <img src={url} alt={label} className="aspect-square w-full rounded-xl object-cover ring-1 ring-border" loading="lazy" />
      <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-600 [&_svg]:size-3.5">
        {icon} {label}
      </span>
    </a>
  );
}

function useAction() {
  const qc = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const run = async (fn: () => Promise<{ ok: boolean }>, done: string) => {
    setBusy(true);
    try {
      unwrap(await fn());
      toast.success(done);
      await qc.invalidateQueries();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** Accept with the final price and fee (prefilled from the request), or decline: one tap each (flow step 3). */
function AnswerForm({ view }: { view: OrderView }) {
  const { order } = view;
  const { busy, run } = useAction();
  const [price, setPrice] = React.useState(String(order.itemPrice ?? 0));
  const [fee, setFee] = React.useState(String(order.fee ?? 0));
  const [declining, setDeclining] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const ok = validMoney(price) && validMoney(fee);
  const total = ok ? round2(num(price) + num(fee)) : null;

  if (declining)
    return (
      <div className="space-y-3">
        <Field id="bo-reason" label="Alasan menolak" hint="Opsional. Dikirim ke klien.">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </Field>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => setDeclining(false)}>
            Kembali
          </Button>
          <Button
            variant="destructive"
            className="flex-1"
            disabled={busy}
            onClick={() => run(() => declineFn({ data: { orderId: order.id, reason } }), 'Request ditolak.')}
          >
            <X /> Tolak request
          </Button>
        </div>
      </div>
    );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field id="bo-price" label={`Harga akhir (${order.currency})`} hint={`Untuk ${order.quantity ?? 1} pcs`}>
          <Input type="number" inputMode="decimal" min={0} step="any" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field id="bo-fee" label={`Fee jastip (${order.currency})`}>
          <Input type="number" inputMode="decimal" min={0} step="any" value={fee} onChange={(e) => setFee(e.target.value)} />
        </Field>
      </div>
      {total != null && (
        <p className="text-sm text-slate-600">
          Total untuk klien: <b className="text-navy">{formatMoney(total, order.currency)}</b>
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={() => setDeclining(true)} disabled={busy}>
          <X /> Tolak
        </Button>
        <ConfirmButton
          variant="accent"
          className="flex-1"
          disabled={busy || !ok}
          title="Terima request ini?"
          description={`Harga akhir ${formatMoney(total, order.currency)} (barang dan fee) dikirim ke klien.`}
          confirmLabel="Ya, terima"
          onConfirm={() => run(() => acceptFn({ data: { orderId: order.id, itemPrice: num(price), fee: num(fee) } }), 'Request diterima. Klien diberi tahu.')}
        >
          <Check /> Terima
        </ConfirmButton>
      </div>
    </div>
  );
}

/** "Sudah dibeli": photo of the item and of the receipt, optional final price (flow step 4). */
function BoughtForm({ view }: { view: OrderView }) {
  const { order } = view;
  const { busy, run } = useAction();
  const [itemPhoto, setItemPhoto] = React.useState<string | null>(null);
  const [receiptPhoto, setReceiptPhoto] = React.useState<string | null>(null);
  const [price, setPrice] = React.useState('');
  const [tried, setTried] = React.useState(false);
  const priceOk = price.trim() === '' || validMoney(price);

  function submit() {
    setTried(true);
    if (!itemPhoto || !receiptPhoto || !priceOk) return;
    void run(
      () =>
        markBoughtFn({
          data: { orderId: order.id, itemPhoto, receiptPhoto, ...(price.trim() ? { itemPrice: num(price) } : {}) },
        }),
      'Ditandai sudah dibeli. Klien melihat foto barang dan struk.',
    );
  }

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <p className="font-bold text-navy">Sudah dibeli?</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <PhotoField value={itemPhoto} onChange={setItemPhoto} label="Foto barang" error={tried && !itemPhoto ? 'Foto barang wajib.' : undefined} />
        <PhotoField value={receiptPhoto} onChange={setReceiptPhoto} label="Foto struk" error={tried && !receiptPhoto ? 'Foto struk wajib.' : undefined} />
      </div>
      <Field
        id="bo-final"
        label={`Harga akhir barang (${order.currency})`}
        hint={`Opsional, jika berbeda dari ${formatMoney(order.itemPrice, order.currency)}. Fee tetap.`}
        error={tried && !priceOk ? 'Harga tidak valid.' : undefined}
      >
        <Input type="number" inputMode="decimal" min={0} step="any" value={price} onChange={(e) => setPrice(e.target.value)} />
      </Field>
      <Button variant="accent" className="w-full" disabled={busy} onClick={submit}>
        <ShoppingBag /> {busy ? 'Menyimpan…' : 'Tandai sudah dibeli'}
      </Button>
    </div>
  );
}

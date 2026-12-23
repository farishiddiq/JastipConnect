import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Download, FileSpreadsheet, MessageCircle, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { advanceFn, shipAllFn, tripSheetFn, updateSheetRowFn } from '@/backend/orders/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { formatKg, formatMoney, waDigits } from '@/components/listing/format';
import { SignedIn } from '@/components/listing/SignedIn';
import { HandoverDialog } from '@/components/orders/HandoverDialog';
import { OrderStatusBadge, PaymentBadge } from '@/components/orders/parts';
import { downloadXlsx } from '@/components/orders/xlsx';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/form';
import { Card, Skeleton } from '@/components/ui/misc';
import { oneTapNext, paymentIsDue, STATUS_LABEL, STEPS, type OrderStatus } from '@/lib/domain/orders';
import { useIsMobile } from '@/hooks/useIsMobile';
import { cn } from '@/lib/utils';
import { errorMessage, unwrap } from '@/lib/errors';

/**
 * The order sheet of one trip (backlog 3.3): one row per order, one-tap next status, inline tracking and notes,
 * WhatsApp per buyer, payment status, totals, filter by status, ship all, Excel export. No limit on orders.
 */
export const Route = createFileRoute('/trips/$id/sheet')({
  head: () => ({ meta: [{ title: 'Lembar order · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat lembar order.">
      <Sheet />
    </SignedIn>
  ),
});

type SheetData = Awaited<ReturnType<typeof tripSheetFn>>;
type Row = SheetData['orders'][number];

function Sheet() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const key = ['sheet', id];
  const q = useQuery({ queryKey: key, queryFn: () => tripSheetFn({ data: { tripId: id } }), retry: false });
  const [filter, setFilter] = React.useState<OrderStatus | 'all'>('all');
  const [shipOpen, setShipOpen] = React.useState(false);
  const mobile = useIsMobile();
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  if (q.isLoading)
    return (
      <div className="container py-8">
        <Skeleton className="h-64" />
      </div>
    );
  if (!q.data)
    return (
      <div className="container max-w-lg py-16">
        <EmptyState
          page
          icon={<FileSpreadsheet />}
          title="Lembar order tidak ditemukan"
          action={
            <Button asChild>
              <Link to="/trips">Ke Trip saya</Link>
            </Button>
          }
        />
      </div>
    );

  const { trip, orders } = q.data;
  const statuses = [...STEPS[trip.kind], 'declined', 'cancelled', 'expired'] as OrderStatus[];
  const shown = filter === 'all' ? orders : orders.filter((o) => o.status === filter);
  const ready = orders.filter((o) => o.status === (trip.kind === 'bagasi' ? 'weighed' : 'bought')).length;

  async function exportExcel() {
    const bagasi = trip.kind === 'bagasi';
    const columns = [
      { header: 'Klien', width: 20 },
      { header: 'Status', width: 18 },
      { header: bagasi ? 'Kg perkiraan' : 'Barang', width: bagasi ? 14 : 30 },
      { header: bagasi ? 'Kg aktual' : 'Jumlah', width: 11 },
      { header: 'Tagihan', width: 16 },
      { header: 'Pembayaran', width: 14 },
      { header: 'Penerima', width: 20 },
      { header: 'HP penerima', width: 18 },
      { header: 'Alamat', width: 40 },
      { header: 'Resi', width: 22 },
      { header: 'Catatan', width: 30 },
    ];
    const rows = shown.map((o) => [
      o.buyerName,
      STATUS_LABEL[o.status],
      bagasi ? o.declaredKg : o.itemTitle,
      bagasi ? o.actualKg : o.quantity,
      o.amountDue != null ? { amount: o.amountDue, currency: o.currency } : null,
      o.paymentStatus === 'paid' ? 'Lunas' : 'Belum bayar',
      o.recipientName,
      o.recipientPhone,
      o.recipientAddress,
      o.trackingNumber,
      o.providerNotes,
    ]);
    try {
      await downloadXlsx(`order-${trip.code.toLowerCase()}.xlsx`, columns, rows);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <div className="container py-6 sm:py-8">
      <PageHeader
        title="Lembar order"
        description={
          <Link to="/t/$code" params={{ code: trip.code }} className="font-semibold text-teal-700 hover:underline">
            {trip.title}
          </Link>
        }
        actions={
          <>
            <Button variant="accent" className="max-md:flex-1" disabled={!ready} onClick={() => setShipOpen(true)}>
              <Truck /> Kirim semua ({ready})
            </Button>
            <Button variant="outline" className="max-md:flex-1" onClick={exportExcel} disabled={!orders.length}>
              <Download /> Excel
            </Button>
          </>
        }
      />

      <dl className="mb-4 grid grid-cols-3 gap-3">
        {trip.kg ? (
          <>
            <Total label="Kg diterima" value={formatKg(trip.kg.accepted)} />
            <Total label="Kg tersisa" value={formatKg(trip.kg.left)} />
          </>
        ) : (
          <>
            <Total label="Barang" value={String(trip.items.length)} />
            <Total label="Diterima" value={String(orders.filter((o) => !['requested', 'declined', 'cancelled', 'expired'].includes(o.status)).length)} />
          </>
        )}
        <Total label="Order" value={String(orders.length)} />
      </dl>

      <div className="mb-3 flex items-center gap-2">
        <label htmlFor="sheet-filter" className="text-sm font-semibold text-navy">
          Status
        </label>
        <Select id="sheet-filter" className="md:max-w-[220px]" value={filter} onChange={(e) => setFilter(e.target.value as OrderStatus | 'all')}>
          <option value="all">Semua ({orders.length})</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]} ({orders.filter((o) => o.status === s).length})
            </option>
          ))}
        </Select>
      </div>

      {shown.length ? (
        <Card className="relative md:overflow-x-auto md:[&_td:first-child]:pl-5 md:[&_td:last-child]:pr-5 md:[&_th:first-child]:pl-5 md:[&_th:last-child]:pr-5">
          <table className="w-full text-left text-sm max-md:table-fixed md:min-w-[1100px]">
            {mobile ? (
              <thead className="border-b border-border text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="w-[38%] py-3 pl-4 pr-2 font-semibold">Klien</th>
                  <th scope="col" className="py-3 pr-2 font-semibold">{trip.kind === 'bagasi' ? 'Berat' : 'Barang'}</th>
                  <th scope="col" className="w-[32%] py-3 pr-4 font-semibold">Status</th>
                </tr>
              </thead>
            ) : (
            <thead className="border-b border-border bg-slate-50 text-xs text-slate-500 [&_th]:font-semibold">
              <tr>
                <th scope="col" className="px-3 py-3">Klien</th>
                <th scope="col" className="px-3 py-3">{trip.kind === 'bagasi' ? 'Kg perkiraan / aktual' : 'Barang'}</th>
                <th scope="col" className="px-3 py-3">Status</th>
                <th scope="col" className="px-3 py-3">Pembayaran</th>
                <th scope="col" className="px-3 py-3">Penerima</th>
                <th scope="col" className="px-3 py-3">Resi dan catatan</th>
              </tr>
            </thead>
            )}
            <tbody className="md:divide-y md:divide-border">
              {shown.map((o, i) => (
                <SheetRow key={o.id} row={o} kind={trip.kind} pricePerKg={trip.pricePerKg} paymentDue={trip.paymentDue} mobile={mobile} defaultOpen={i === 0} onChange={refresh} />
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState icon={<FileSpreadsheet />} title={orders.length ? 'Tidak ada order dengan status ini' : 'Belum ada order'} description={orders.length ? undefined : 'Bagikan link trip supaya request masuk.'} />
      )}

      {shipOpen && <ShipAllDialog tripId={trip.id} count={ready} onClose={() => setShipOpen(false)} onDone={refresh} />}
    </div>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 shadow-card md:p-4">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="num text-xl font-bold text-navy md:text-[28px] md:leading-9">{value}</dd>
    </div>
  );
}

function SheetRow({ row: o, kind, pricePerKg, paymentDue, mobile, defaultOpen, onChange }: { row: Row; mobile: boolean; defaultOpen: boolean; kind: 'bagasi' | 'barang'; pricePerKg: number | null; paymentDue: SheetData['trip']['paymentDue']; onChange: () => void }) {
  const [tracking, setTracking] = React.useState(o.trackingNumber ?? '');
  const [notes, setNotes] = React.useState(o.providerNotes ?? '');
  const [busy, setBusy] = React.useState(false);
  const [weigh, setWeigh] = React.useState(false);
  const [open, setOpen] = React.useState(defaultOpen);
  const next = oneTapNext(kind, o.status);
  // Declined, cancelled or expired: nothing to collect or to ship, so no payment and no fields.
  const stopped = !STEPS[kind].includes(o.status);
  const due = paymentIsDue(kind, paymentDue, o.status);
  const needsWeigh = kind === 'bagasi' && (o.status === 'dropped_off' || o.status === 'weighed');
  const dirty = tracking !== (o.trackingNumber ?? '') || notes !== (o.providerNotes ?? '');

  async function act(fn: () => Promise<{ ok: boolean }>, done: string) {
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

  const details = (
        <form
          className="grid gap-1.5 max-md:grid-cols-2 max-md:gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(() => updateSheetRowFn({ data: { orderId: o.id, trackingNumber: tracking, providerNotes: notes } }), 'Tersimpan');
          }}
        >
          <label className="sr-only" htmlFor={`trk-${o.id}`}>
            Nomor resi {o.buyerName}
          </label>
          <Input id={`trk-${o.id}`} className="h-9 text-sm max-md:h-10 max-md:text-xs" placeholder="Nomor resi" maxLength={100} value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <label className="sr-only" htmlFor={`note-${o.id}`}>
            Catatan {o.buyerName}
          </label>
          <Input id={`note-${o.id}`} className="h-9 text-sm max-md:h-10 max-md:text-xs" placeholder="Catatan" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          {dirty && (
            <Button type="submit" size="sm" variant="soft" className="max-md:col-span-2" disabled={busy}>
              Simpan
            </Button>
          )}
        </form>
  );

  // Phones: three compact columns, with recipient, tracking number and notes behind "Rincian".
  if (mobile)
    return (
      <>
        <tr className={open ? undefined : 'border-b border-border last:border-0'}>
          <td className="h-px py-3.5 pl-4 pr-2 align-top">
            <div className="flex h-full flex-col">
        <Link to="/orders/$id" params={{ id: o.id }} className="flex min-h-9 items-center font-semibold text-navy hover:underline">
          {o.buyerName}
        </Link>
        {o.buyerPhone && (
          <a
            href={`https://wa.me/${waDigits(o.buyerPhone)}`}
            target="_blank"
            rel="noreferrer noopener"
            className="flex min-h-9 w-fit items-center gap-1 rounded-lg text-xs font-semibold text-teal-700 hover:underline"
            aria-label={`WhatsApp ${o.buyerName}`}
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
          </a>
        )}
              <button type="button" className="mt-auto flex min-h-9 items-center gap-1 text-left text-xs font-semibold text-slate-600" aria-expanded={open} aria-label={`${open ? 'Tutup rincian' : 'Rincian'} ${o.buyerName}`} onClick={() => setOpen(!open)}>
                {open ? 'Tutup' : 'Rincian'} <ChevronDown className={cn('h-3.5 w-3.5', open && 'rotate-180')} aria-hidden />
              </button>
            </div>
          </td>
          <td className="num h-px py-3.5 pr-2 align-top text-xs text-navy">
            <div className="flex h-full flex-col">
              <div>{kind === 'bagasi' ? (
          <>
            {formatKg(o.declaredKg)} / {o.actualKg != null ? formatKg(o.actualKg) : '-'}
            {o.actualKg != null && o.declaredKg != null && o.actualKg !== o.declaredKg && (
              <span className="block text-xs text-slate-500">
                selisih {o.actualKg > o.declaredKg ? '+' : ''}
                {formatKg(Math.round((o.actualKg - o.declaredKg) * 10) / 10)}
              </span>
            )}
          </>
        ) : (
          <>
            {o.itemTitle} × {o.quantity}
          </>
        )}</div>
              {!stopped && <span className="mt-1.5 block text-xs font-bold text-navy">{formatMoney(o.amountDue, o.currency)}</span>}
              {o.paymentProofId && o.paymentStatus !== 'paid' && <span className="mt-0.5 block text-[11px] font-semibold text-warn-700">Ada bukti bayar</span>}
          {o.status === 'weighed' && (
            <button type="button" className="mt-auto min-h-9 text-left text-xs font-bold text-teal-700" onClick={() => setWeigh(true)}>
              Koreksi berat
            </button>
          )}
            </div>
          </td>
          <td className="py-3.5 pr-4 align-top [&_button]:h-9 [&_button]:w-full [&_button]:rounded-lg [&_button]:px-1 [&_button]:text-xs">
            <div className="grid gap-2 [&>a]:h-9 [&>a]:rounded-lg [&>a]:px-1 [&>a]:text-xs">
              <OrderStatusBadge status={o.status} className="justify-center px-1 !text-[11px]" />
              {!stopped && <PaymentBadge status={o.paymentStatus} due={due} className="justify-center px-1 !text-[11px]" />}
              {o.cancelRequestedAt && <span className="text-center text-[11px] font-semibold text-warn-700">Minta batal</span>}
          {o.status === 'requested' && (
            <Button asChild size="sm">
              <Link to="/orders/$id" params={{ id: o.id }}>
                Jawab
              </Link>
            </Button>
          )}
          {next && (
            <ConfirmButton
              size="sm"
              className="!h-auto min-h-9 whitespace-normal py-1 leading-4"
              disabled={busy}
              title={`Tandai ${STATUS_LABEL[next].toLowerCase()}?`}
              description={`Order ${o.buyerName}. Status tidak bisa dimundurkan, dan klien melihat perubahannya.`}
              confirmLabel={`Ya, ${STATUS_LABEL[next].toLowerCase()}`}
              onConfirm={() => act(() => advanceFn({ data: { orderId: o.id } }), STATUS_LABEL[next])}
            >
              Tandai {STATUS_LABEL[next].toLowerCase()}
            </ConfirmButton>
          )}
          {o.status === 'dropped_off' && (
            <Button size="sm" onClick={() => setWeigh(true)}>
              Timbang
            </Button>
          )}
          {kind === 'barang' && o.status === 'accepted' && (
            <Button asChild size="sm" variant="outline">
              <Link to="/orders/$id" params={{ id: o.id }}>
                Sudah dibeli
              </Link>
            </Button>
          )}
            </div>
        {weigh && (
          <HandoverDialog orderId={o.id} declaredKg={o.declaredKg} actualKg={o.actualKg} pricePerKg={pricePerKg} currency={o.currency} open onOpenChange={setWeigh} onDone={onChange} />
        )}
          </td>
        </tr>
        {open && (
          <tr className="border-b border-border last:border-0">
            <td colSpan={3} className="px-3 pb-4">
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                <p className="text-[11px]">Penerima</p>
                <p className="num mt-1 font-bold text-navy">
                  {o.recipientName}
                  {o.recipientPhone && ` · ${o.recipientPhone}`}
                </p>
                <p className="mt-1 whitespace-pre-line">{o.recipientAddress}</p>
                {!stopped && <div className="mt-3">{details}</div>}
              </div>
            </td>
          </tr>
        )}
      </>
    );

  return (
    <tr className="align-top transition-colors hover:bg-slate-50/60">
      <td className="px-3 py-3">
        <Link to="/orders/$id" params={{ id: o.id }} className="font-semibold text-navy hover:underline">
          {o.buyerName}
        </Link>
        {o.buyerPhone && (
          <a
            href={`https://wa.me/${waDigits(o.buyerPhone)}`}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-1 flex w-fit items-center gap-1 rounded-lg text-xs font-semibold text-teal-700 hover:underline"
            aria-label={`WhatsApp ${o.buyerName}`}
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
          </a>
        )}
      </td>
      <td className="num px-3 py-3">
        {kind === 'bagasi' ? (
          <>
            {formatKg(o.declaredKg)} / {o.actualKg != null ? formatKg(o.actualKg) : '-'}
            {o.actualKg != null && o.declaredKg != null && o.actualKg !== o.declaredKg && (
              <span className="block text-xs text-slate-500">
                selisih {o.actualKg > o.declaredKg ? '+' : ''}
                {formatKg(Math.round((o.actualKg - o.declaredKg) * 10) / 10)}
              </span>
            )}
          </>
        ) : (
          <>
            {o.itemTitle} × {o.quantity}
          </>
        )}
      </td>
      <td className="px-3 py-3">
        <OrderStatusBadge status={o.status} />
        {o.cancelRequestedAt && <span className="mt-1 block text-xs font-semibold text-warn-700">Minta batal</span>}
        <div className="mt-2 flex flex-wrap gap-1">
          {o.status === 'requested' && (
            <Button asChild size="sm">
              <Link to="/orders/$id" params={{ id: o.id }}>
                Jawab
              </Link>
            </Button>
          )}
          {next && (
            <ConfirmButton
              size="sm"
              disabled={busy}
              title={`Tandai ${STATUS_LABEL[next].toLowerCase()}?`}
              description={`Order ${o.buyerName}. Status tidak bisa dimundurkan, dan klien melihat perubahannya.`}
              confirmLabel={`Ya, ${STATUS_LABEL[next].toLowerCase()}`}
              onConfirm={() => act(() => advanceFn({ data: { orderId: o.id } }), STATUS_LABEL[next])}
            >
              Tandai {STATUS_LABEL[next].toLowerCase()}
            </ConfirmButton>
          )}
          {needsWeigh && (
            <Button size="sm" variant={o.status === 'dropped_off' ? 'default' : 'outline'} onClick={() => setWeigh(true)}>
              {o.status === 'weighed' ? 'Koreksi berat' : 'Timbang'}
            </Button>
          )}
          {kind === 'barang' && o.status === 'accepted' && (
            <Button asChild size="sm" variant="outline">
              <Link to="/orders/$id" params={{ id: o.id }}>
                Sudah dibeli
              </Link>
            </Button>
          )}
        </div>
        {weigh && (
          <HandoverDialog orderId={o.id} declaredKg={o.declaredKg} actualKg={o.actualKg} pricePerKg={pricePerKg} currency={o.currency} open onOpenChange={setWeigh} onDone={onChange} />
        )}
      </td>
      <td className="px-3 py-3">
        {!stopped && (
          <>
            <PaymentBadge status={o.paymentStatus} due={due} />
            <span className="num mt-1.5 block text-sm font-bold text-navy">{formatMoney(o.amountDue, o.currency)}</span>
          </>
        )}
        {o.paymentProofId && o.paymentStatus !== 'paid' && <span className="block text-xs font-semibold text-warn-700">Ada bukti bayar</span>}
      </td>
      <td className="max-w-[220px] px-3 py-3 text-xs text-slate-600">
        <span className="block font-semibold text-navy">{o.recipientName}</span>
        {o.recipientPhone}
        <span className="block whitespace-pre-line">{o.recipientAddress}</span>
      </td>
      <td className="px-3 py-3">{!stopped && details}</td>
    </tr>
  );
}

function ShipAllDialog({ tripId, count, onClose, onDone }: { tripId: string; count: number; onClose: () => void; onDone: () => void }) {
  const [tracking, setTracking] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  async function ship() {
    setBusy(true);
    try {
      const r = unwrap(await shipAllFn({ data: { tripId, trackingNumber: tracking || null } }));
      toast.success(`${r.shipped} order dikirim`, { description: 'Setiap klien mendapat kabar.' });
      onDone();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Kirim semua</DialogTitle>
          <DialogDescription>{count} order yang siap ditandai Dikirim, dan setiap klien diberi tahu.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field id="ship-tracking" label="Nomor resi (opsional)" hint="Dipakai untuk order yang belum punya resi.">
            <Input maxLength={100} value={tracking} onChange={(e) => setTracking(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button disabled={busy} onClick={ship}>
            <Truck /> {busy ? 'Mengirim…' : `Tandai ${count} dikirim`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

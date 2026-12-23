import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown, Clock, MapPin, MessageCircle, Navigation, Package, Phone, Scale, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { acceptFn, advanceFn, answerCancelFn, cancelFn, confirmReceivedFn, declineFn, getOrderFn, rateFn } from '@/backend/orders/functions';
import type { OrderView } from '@/backend/views';
import { BarangOrderPanel } from '@/components/barang/BarangOrderPanel';
import { Avatar, EmptyState, IconFact, SafetyReminder, StarInput, StarRating } from '@/components/listing/display';
import { RouteLine } from '@/components/listing/TripCard';
import { formatDate, formatDateTime, formatKg, formatMoney, KIND_LABEL, waDigits } from '@/components/listing/format';
import { SignedIn } from '@/components/listing/SignedIn';
import { useCatalog, type Catalog } from '@/components/listing/useCatalog';
import { ChatThread } from '@/components/orders/ChatThread';
import { HandoverDialog } from '@/components/orders/HandoverDialog';
import { OrderTimeline } from '@/components/orders/parts';
import { PaymentCard } from '@/components/orders/PaymentCard';
import { ReportButton } from '@/components/report/ReportDialog';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { Field, Textarea } from '@/components/ui/form';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { oneTapNext, paymentIsDue, STATUS_LABEL, STEPS } from '@/lib/domain/orders';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

/**
 * One order for its buyer and its provider, both kinds (backlog 3.2, 3.4, 4.1, 4.2, 4.5, 4.8): the whole request
 * on one screen. The first card says where the order stands and holds the next action; the rest follows in the order it is
 * needed. It refreshes itself, so the buyer sees the provider's changes.
 */
export const Route = createFileRoute('/orders/$id')({
  head: () => ({ meta: [{ title: 'Order · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat order ini.">
      <OrderPage />
    </SignedIn>
  ),
});

function OrderPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['order', id], queryFn: () => getOrderFn({ data: { orderId: id } }), refetchInterval: 15_000, retry: false });
  const catalog = useCatalog();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['order', id] });
    void qc.invalidateQueries({ queryKey: ['orders'] });
  };

  if (q.isLoading || (q.data && !catalog.data))
    return (
      <div className="container max-w-4xl py-8">
        <Skeleton className="h-96" />
      </div>
    );
  if (!q.data)
    return (
      <div className="container max-w-lg py-16">
        <EmptyState
          page
          icon={<Package />}
          title="Order tidak ditemukan"
          action={
            <Button asChild>
              <Link to="/orders">Ke daftar order</Link>
            </Button>
          }
        />
      </div>
    );
  return <Order view={q.data} catalog={catalog.data!} onChange={refresh} />;
}

function Order({ view, catalog, onChange }: { view: OrderView; catalog: Catalog; onChange: () => void }) {
  const { order, trip, party } = view;
  // The buyer sees the item and its price inside "Detail request"; the provider keeps its card with the answer form.
  const settled = order.status === 'delivered' && order.paymentStatus === 'paid';
  const itemInDetail = party !== 'provider' && order.kind === 'barang';
  const cats = catalog.categories;
  const label = (k: string) => cats.find((c) => c.key === k)?.label ?? k;
  const resi = order.trackingNumber && (
    <Tile label="Nomor resi" className={party === 'provider' ? undefined : 'bg-teal-50'}>
      <span className="num">{order.trackingNumber}</span>
    </Tile>
  );
  const weighEvents = view.events.filter((e) => e.type === 'weighed' || e.type === 'weight_corrected');
  // For the provider of a Barang order the item has its own card, so this one holds little more than the address.
  const detailAside = party === 'provider' && order.kind === 'barang';
  const diff = order.actualKg != null && order.declaredKg != null ? Math.round((order.actualKg - order.declaredKg) * 10) / 10 : null;
  const detail = (
    <Card className={cn('p-4 sm:p-5', party === 'provider' ? 'max-lg:order-3' : 'max-lg:order-5')}>
      <h2 className="text-lg font-bold text-navy">Detail request</h2>
      <div className={cn('mt-3 space-y-3 text-sm md:grid md:gap-3 md:space-y-0', detailAside ? 'md:grid-cols-1' : 'md:grid-cols-2')}>
        {order.kind === 'bagasi' ? (
          <>
            <div className="grid grid-cols-2 gap-2 md:col-span-2 md:gap-3">
              <Tile label="Berat perkiraan">{formatKg(order.declaredKg)}</Tile>
              <Tile label="Berat aktual" className="relative">
                <span
                  data-testid="actual-kg"
                  className={cn(order.actualKg == null && party === 'provider' && 'text-slate-600')}
                >
                  {order.actualKg != null ? formatKg(order.actualKg) : 'Belum ditimbang'}
                </span>
                {diff != null && diff !== 0 && (
                  <span className="absolute right-3 top-2.5 text-xs text-teal-700">
                    <span className="sr-only">Selisih </span>
                    {diff > 0 ? '+' : ''}
                    {formatKg(diff)}
                  </span>
                )}
              </Tile>
            </div>
            {party === 'provider' ? (
              <Tile label="Isi titipan">{(order.contents ?? []).map(label).join(', ') || '-'}</Tile>
            ) : (
            <div>
              <p className="mb-1.5 text-[13px] text-slate-500">Isi titipan</p>
              {(order.contents ?? []).length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {(order.contents ?? []).map((k) => (
                    <li key={k}>
                      <Badge tone="muted">{label(k)}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-medium text-navy">-</p>
              )}
            </div>
            )}
          </>
        ) : itemInDetail ? (
          <div className="md:col-span-2">
            <BarangOrderPanel view={view} bare />
          </div>
        ) : null}
        {party === 'provider' && resi}
        {party === 'provider' ? (
          <Tile label="Penerima">
            {order.recipientName}
            <span className="mt-0.5 block font-normal text-slate-600">{order.recipientPhone}</span>
            <span className="block whitespace-pre-line font-normal text-slate-600">{order.recipientAddress}</span>
          </Tile>
        ) : (
        <>
        {resi}
        <div className={cn('border-t border-border pt-3', order.kind === 'bagasi' && 'md:border-0 md:pt-0', order.kind === 'barang' && 'md:col-span-2')}>
          <p className="mb-2 text-[13px] text-slate-500">Penerima</p>
          <ul className="space-y-1.5 text-navy">
            <li className="flex items-center gap-2.5">
              <UserRound className="h-[18px] w-[18px] shrink-0 text-teal-700" aria-hidden />
              {order.recipientName}
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="h-[18px] w-[18px] shrink-0 text-teal-700" aria-hidden />
              {order.recipientPhone}
            </li>
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-[18px] w-[18px] shrink-0 text-teal-700" aria-hidden />
              <span className="whitespace-pre-line">{order.recipientAddress}</span>
            </li>
          </ul>
        </div>
        </>
        )}
        {order.note && (
          <div className="rounded-2xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Catatan klien</p>
            <p className="mt-0.5 font-medium text-navy">{order.note}</p>
          </div>
        )}
        {party === 'provider' && order.providerNotes && (
          <div className="rounded-2xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Catatan Anda</p>
            <p className="mt-0.5 font-medium text-navy">{order.providerNotes}</p>
          </div>
        )}
      </div>
      {order.handoverPhotoUrl && (
        <figure className="mt-4">
          <img src={order.handoverPhotoUrl} alt="Foto serah terima" className="h-40 rounded-xl object-cover" />
          <figcaption className="mt-1 text-xs text-slate-500">Foto serah terima{order.handoverAt ? `, ${formatDateTime(order.handoverAt)}` : ''}</figcaption>
        </figure>
      )}
      {weighEvents.length > 1 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-navy">Riwayat timbang</summary>
          <ul className="mt-2 space-y-1 text-slate-600">
            {weighEvents.map((e, i) => (
              <li key={i} className="num">
                {formatDateTime(e.at)}: {e.data?.previousKg != null ? `${formatKg(Number(e.data.previousKg))} → ` : ''}
                {formatKg(Number(e.data?.actualKg))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );

  return (
    <div className="container max-w-5xl py-4 sm:py-6">
      <Link to="/orders" className="mb-3 inline-flex h-10 items-center gap-1.5 rounded-lg pr-2 text-sm font-semibold text-slate-500 hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Semua order
      </Link>
      <header className="mb-4 rounded-3xl bg-white p-4 shadow-card md:mb-5 md:grid md:grid-cols-[1fr_auto] md:items-end md:gap-x-8 md:p-5">
        <div className="min-w-0">
          <p className="flex items-center justify-between gap-2 text-sm text-slate-500 md:justify-start md:gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">{KIND_LABEL[order.kind]}</span>
            <span>{party === 'buyer' ? 'Order Anda' : `Dari ${view.buyer.name}`}</span>
          </p>
          <h1 className="mt-2 text-lg md:mt-3 font-bold leading-6 tracking-tight text-navy sm:text-2xl sm:leading-8">
            <Link to="/t/$code" params={{ code: trip.code }} className="hover:underline">
              {trip.title}
            </Link>
          </h1>
          <RouteLine from={trip.origin.city} to={trip.destination.city} className="mt-3 max-md:hidden md:max-w-md" />
          {/* Phones: one line, so where the order stands is on the first screen. */}
          <p className="num mt-1 text-[13px] text-slate-500 md:hidden">
            Batas {formatDate(trip.deadline)} · berangkat {formatDate(trip.departureDate)}
          </p>
        </div>
        <dl className="grid grid-cols-2 divide-x divide-border rounded-xl bg-slate-50 py-3 max-md:hidden md:px-1">
          <IconFact icon={<Clock className="!stroke-2" aria-hidden />} label="Batas" value={formatDate(trip.deadline)} />
          <IconFact icon={<Navigation className="fill-current" aria-hidden />} label="Berangkat" value={formatDate(trip.departureDate)} />
        </dl>
      </header>

      <div className="flex flex-col gap-4 md:gap-5 lg:grid lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 max-lg:contents lg:space-y-5">
          <div className="max-lg:order-1">
            {party === 'provider' && <ProviderActions view={view} onChange={onChange} />}
            {party === 'buyer' && <BuyerStatus view={view} onChange={onChange} />}
          </div>
          {order.kind === 'barang' && !itemInDetail && (
            <div className="max-lg:order-2">
              <BarangOrderPanel view={view} />
            </div>
          )}

          {!detailAside && detail}

          <div id="chat" className="scroll-mt-20 max-lg:order-6">
            <ChatThread view={view} onChange={onChange} />
          </div>
        </div>

        <aside className="max-lg:contents lg:space-y-5">
          {detailAside && detail}
          {/* A finished order asks for stars; the paid bill moves below it. */}
          {settled && (
            <div className="max-lg:order-2 empty:hidden">
              <RatingCard view={view} onChange={onChange} />
            </div>
          )}
          <div id="bayar" className={cn('scroll-mt-20 empty:hidden', party === 'provider' ? 'max-lg:order-4' : 'max-lg:order-3')}>
            <PaymentCard view={view} catalog={catalog} onChange={onChange} />
          </div>
          {!settled && (
            <div className="max-lg:order-4 empty:hidden">
              <RatingCard view={view} onChange={onChange} />
            </div>
          )}
          <div className="max-lg:order-7 empty:hidden">
            <CancelCard view={view} onChange={onChange} />
          </div>
          <SafetyReminder text={catalog.texts.safety_reminder} className="max-lg:order-8" />
          <div className="flex justify-end max-lg:order-9">
            <ReportButton targetType="order" targetId={order.id} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function Tile({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rounded-xl bg-slate-50 px-3 py-2 md:px-4 md:py-2.5', className)}>
      <p className="text-xs text-slate-500">{label}</p>
      <div className="mt-0.5 text-sm font-bold text-navy">{children}</div>
    </div>
  );
}

function useRun(onChange: () => void) {
  const [busy, setBusy] = React.useState(false);
  const run = async (fn: () => Promise<{ ok: boolean }>, done: string) => {
    setBusy(true);
    try {
      unwrap(await fn());
      toast.success(done);
      onChange();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function HoldNote({ until, box }: { until: Date | string | null; box?: boolean }) {
  if (!until) return null;
  if (box)
    return (
      <p className="flex items-center gap-3 rounded-xl bg-warn-50 p-2.5 text-[13px] text-warn-700">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warn-200">
          <Clock className="h-4 w-4" aria-hidden />
        </span>
        <span>
          <b className="block">Ditahan sampai {formatDateTime(until)}</b>
          Setelah itu request kedaluwarsa.
        </span>
      </p>
    );
  return (
    <p className="flex items-center gap-1.5 text-[13px] text-slate-600">
      <Clock className="h-4 w-4" aria-hidden /> Ditahan sampai {formatDateTime(until)}. Setelah itu request kedaluwarsa.
    </p>
  );
}

/**
 * Where the order stands, for both sides: the step, a headline, and the way travelled. Phones get a bar with the dates
 * folded away; wider screens the whole line. An order that stopped has no line, only when it stopped.
 */
function StatusHead({ view, title }: { view: OrderView; title?: string }) {
  const { kind, status } = view.order;
  const steps = STEPS[kind];
  const idx = steps.indexOf(status);
  const stopped = idx < 0 ? view.events.filter((e) => e.type === status).at(-1)?.at : undefined;
  return (
    <div>
      <p className={cn('text-xs font-semibold', idx >= 0 ? 'text-teal-700' : 'text-slate-500')}>
        {STATUS_LABEL[status]}
        {idx >= 0 ? ` · langkah ${idx + 1} dari ${steps.length}` : stopped && ` · ${formatDateTime(stopped)}`}
      </p>
      <h2 className="mt-1 text-lg font-bold leading-6 text-navy md:text-xl">{title}</h2>
      {idx >= 0 && (
        <>
          <div className="mt-4 max-md:hidden">
            <OrderTimeline kind={kind} status={status} events={view.events} />
          </div>
          <details className="group mt-3 md:hidden">
            <summary className="cursor-pointer list-none rounded-lg [&::-webkit-details-marker]:hidden">
              <span className="flex gap-1.5" aria-hidden>
                {steps.map((st, i) => (
                  <span key={st} className={cn('h-1.5 flex-1 rounded-full', i <= idx ? 'bg-teal-500' : 'bg-slate-200')} />
                ))}
              </span>
              <span className="flex min-h-9 items-center gap-1 pt-1 text-[13px] font-semibold text-slate-600">
                Lihat semua langkah <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
              </span>
            </summary>
            <div className="pt-2">
              <OrderTimeline kind={kind} status={status} events={view.events} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}

/** The other side of the order, with the way to reach them. */
function Contact({ name, seed, url, role, children }: { name: string; seed?: string; url?: string | null; role: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-border pt-4">
      <Avatar name={name} seed={seed} url={url} size={40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-navy">{name}</p>
        <p className="text-xs text-slate-500">{role}</p>
      </div>
      {children}
    </div>
  );
}

/** What the buyer is waiting for, or has to do, in one line. */
function BuyerStatus({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const { order } = view;
  const { busy, run } = useRun(onChange);
  const due = order.paymentStatus === 'unpaid' && paymentIsDue(order.kind, view.trip.paymentDue, order.status);
  const sent = !!(order.paymentProofUrl || order.paymentNote);
  // Ready but not shipped: what the buyer reads depends on the money.
  const ready = order.paymentStatus === 'paid' ? 'Lunas. Menunggu dikirim.' : due ? (sent ? 'Penyedia mengecek pembayaran Anda.' : 'Saatnya bayar.') : 'Menunggu dikirim.';
  const text: Partial<Record<typeof order.status, string>> = {
    requested: 'Menunggu jawaban penyedia.',
    accepted: order.kind === 'bagasi' ? 'Diterima. Serahkan titipan sebelum batas drop-off.' : 'Diterima. Penyedia akan membelikan barang.',
    dropped_off: 'Titipan sudah diserahkan. Menunggu ditimbang.',
    weighed: `Sudah ditimbang. ${ready}`,
    bought: `Barang sudah dibeli. ${ready}`,
    shipped: 'Dalam perjalanan.',
    delivered: order.rating == null ? 'Sampai. Beri bintang untuk penyedia.' : 'Order selesai.',
    declined: 'Request ditolak penyedia.',
    cancelled: 'Order dibatalkan.',
    expired: 'Penyedia tidak menjawab tepat waktu, jadi request kedaluwarsa.',
  };
  const provider = view.provider;
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <StatusHead view={view} title={text[order.status]} />
      {/* On a wide screen the bill is beside this card. */}
      {due && !sent && (
        <Button asChild size="lg" className="w-full lg:hidden">
          <a href="#bayar">Bayar {formatMoney(order.amountDue, order.currency)}</a>
        </Button>
      )}
      {order.status === 'requested' && <HoldNote until={order.holdExpiresAt} />}
      {order.status === 'shipped' && (
        <ConfirmButton
          size="lg"
          className="max-md:w-full"
          disabled={busy}
          title="Barang sudah diterima?"
          description="Order ditandai sampai dan tidak bisa dikembalikan ke Dikirim."
          confirmLabel="Ya, sudah diterima"
          onConfirm={() => run(() => confirmReceivedFn({ data: { orderId: order.id } }), 'Order ditandai sampai')}
        >
          Tandai sudah sampai
        </ConfirmButton>
      )}
      {order.cancelRequestedAt && <p className="text-[13px] text-slate-700">Permintaan batal Anda menunggu persetujuan penyedia.</p>}
      {provider && (
        <Contact name={provider.name} seed={provider.id} url={provider.avatarUrl} role="Penyedia">
          <Button asChild variant="soft" size="sm" className="h-10">
            <a href="#chat">Tulis pesan</a>
          </Button>
        </Contact>
      )}
    </Card>
  );
}

/** The provider works the order here: answer the request, one-tap next, weigh, answer a late cancellation. */
function ProviderActions({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const { order, trip, buyer } = view;
  const { busy, run } = useRun(onChange);
  const [declining, setDeclining] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [weigh, setWeigh] = React.useState(false);
  const next = oneTapNext(order.kind, order.status);
  const canWeigh = order.kind === 'bagasi' && ['accepted', 'dropped_off', 'weighed'].includes(order.status);
  const unpaid = order.paymentStatus === 'unpaid';
  const headline: Record<typeof order.status, string> = {
    requested: 'Request baru',
    accepted: order.kind === 'bagasi' ? 'Menunggu titipan diserahkan' : 'Beli barang, lalu unggah buktinya',
    dropped_off: 'Timbang titipan',
    weighed: unpaid ? 'Siap dikirim, belum lunas' : 'Siap dikirim',
    bought: unpaid ? 'Siap dikirim, belum lunas' : 'Siap dikirim',
    shipped: 'Dalam perjalanan ke penerima',
    delivered: unpaid ? 'Sudah sampai, belum lunas' : 'Selesai',
    declined: 'Request Anda tolak',
    cancelled: 'Order dibatalkan',
    expired: 'Request kedaluwarsa',
  };

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <StatusHead view={view} title={headline[order.status]} />

      {order.status === 'requested' && (
        <>
          <p className={cn('text-sm text-slate-700', order.kind === 'bagasi' && 'sr-only')}>
            {order.kind === 'bagasi'
              ? `${buyer.name} ingin titip ${formatKg(order.declaredKg)} · perkiraan ${formatMoney(order.amountDue, order.currency)}. Sisa bagasi ${formatKg(trip.kg?.left)}.`
              : `${buyer.name} meminta ${view.item?.title ?? 'barang'} × ${order.quantity}.`}
          </p>
          {order.kind === 'bagasi' && (
            <div className="grid grid-cols-3 gap-2.5" aria-hidden>
              <Tile label="Titip">{formatKg(order.declaredKg)}</Tile>
              <Tile label="Perkiraan">{formatMoney(order.amountDue, order.currency)}</Tile>
              <Tile label="Sisa bagasi">{formatKg(trip.kg?.left)}</Tile>
            </div>
          )}
          <HoldNote until={order.holdExpiresAt} box />
          {order.kind === 'bagasi' && (
            <div className="flex flex-wrap gap-2 max-md:grid max-md:grid-cols-2 md:[&>button]:min-w-36">
              <ConfirmButton
                size="lg"
                disabled={busy}
                title="Terima request ini?"
                description={`${formatKg(order.declaredKg)} dari ${buyer.name} masuk ke bagasi Anda, dan klien diberi tahu.`}
                confirmLabel="Ya, terima"
                onConfirm={() => run(() => acceptFn({ data: { orderId: order.id } }), 'Request diterima')}
              >
                Terima
              </ConfirmButton>
              <Button size="lg" variant="destructive-outline" disabled={busy} onClick={() => setDeclining(!declining)} aria-expanded={declining}>
                Tolak
              </Button>
            </div>
          )}
          {declining && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => declineFn({ data: { orderId: order.id, reason: reason || null } }), 'Request ditolak');
              }}
            >
              <Field id="decline-reason" label="Alasan (opsional, dikirim ke klien)">
                <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[64px]" />
              </Field>
              <Button type="submit" variant="destructive" disabled={busy}>
                Tolak request
              </Button>
            </form>
          )}
        </>
      )}

      {order.cancelRequestedAt && (
        <div className="rounded-2xl bg-warn-50 p-3">
          <p className="text-sm font-semibold text-warn-700">Klien minta batal setelah batas. Setujui?</p>
          <div className="mt-2 flex gap-2">
            <ConfirmButton
              size="sm"
              disabled={busy}
              title="Setujui pembatalan?"
              description="Order dibatalkan dan tidak bisa diaktifkan lagi."
              confirmLabel="Ya, batalkan order"
              danger
              onConfirm={() => run(() => answerCancelFn({ data: { orderId: order.id, approve: true } }), 'Pembatalan disetujui')}
            >
              Setujui batal
            </ConfirmButton>
            <ConfirmButton
              size="sm"
              variant="outline"
              disabled={busy}
              title="Tolak pembatalan?"
              description="Order tetap berjalan, dan klien diberi tahu."
              confirmLabel="Ya, tolak pembatalan"
              onConfirm={() => run(() => answerCancelFn({ data: { orderId: order.id, approve: false } }), 'Pembatalan ditolak')}
            >
              Tolak
            </ConfirmButton>
          </div>
        </div>
      )}

      {(next || canWeigh) && order.status !== 'requested' && (
        <div className="flex flex-wrap gap-2 max-md:grid">
          {order.status === 'dropped_off' && (
            <Button size="lg" onClick={() => setWeigh(true)}>
              <Scale /> Timbang
            </Button>
          )}
          {next && (
            <ConfirmButton
              size="lg"
              variant={order.status === 'dropped_off' ? 'outline' : 'default'}
              disabled={busy}
              title={`Tandai ${STATUS_LABEL[next].toLowerCase()}?`}
              description="Status tidak bisa dimundurkan, dan klien melihat perubahannya."
              confirmLabel={`Ya, ${STATUS_LABEL[next].toLowerCase()}`}
              onConfirm={() => run(() => advanceFn({ data: { orderId: order.id } }), STATUS_LABEL[next])}
            >
              Tandai {STATUS_LABEL[next].toLowerCase()}
            </ConfirmButton>
          )}
          {canWeigh && order.status !== 'dropped_off' && (
            <Button size="lg" variant="outline" onClick={() => setWeigh(true)}>
              <Scale /> {order.actualKg != null ? 'Koreksi berat' : 'Timbang sekarang'}
            </Button>
          )}
        </div>
      )}
      <Contact name={buyer.name} role="Klien">
        {buyer.phone && (
          <Button asChild variant="soft" size="sm" className="h-10">
            <a href={`https://wa.me/${waDigits(buyer.phone)}`} target="_blank" rel="noreferrer noopener" aria-label={`WhatsApp ${buyer.name.split(' ')[0]}`}>
              <MessageCircle /> WhatsApp
            </a>
          </Button>
        )}
      </Contact>
      {weigh && (
        <HandoverDialog
          orderId={order.id}
          declaredKg={order.declaredKg}
          actualKg={order.actualKg}
          pricePerKg={order.pricePerKg}
          currency={order.currency}
          open
          onOpenChange={setWeigh}
          onDone={() => {
            toast.success('Berat tersimpan');
            onChange();
          }}
        />
      )}
    </Card>
  );
}

/** Stars after delivery (backlog 4.5): the buyer rates the provider, the provider rates the buyer. Once each. */
function RatingCard({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const { order, party } = view;
  const [stars, setStars] = React.useState(0);
  const { busy, run } = useRun(onChange);
  if (order.status !== 'delivered' || party === 'admin') return null;
  const given = party === 'buyer' ? order.rating : order.buyerRating;
  const who = party === 'buyer' ? (view.provider?.name ?? 'penyedia') : view.buyer.name;
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-lg font-bold text-navy">Rating untuk {who}</h2>
      {given != null ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
          <StarRating value={given} /> Terima kasih.
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          <StarInput value={stars} onChange={setStars} label={`Bintang untuk ${who}`} />
          <Button className="max-md:w-full" disabled={!stars || busy} onClick={() => run(() => rateFn({ data: { orderId: order.id, stars, as: party === 'buyer' ? 'buyer' : 'provider' } }), 'Rating terkirim')}>
            Kirim rating
          </Button>
        </div>
      )}
    </Card>
  );
}

/** Buyer cancels: free until the deadline; after it, the request goes to the provider (backlog 4.8). The server says which. */
function CancelCard({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const { order, cancel, providerBlocked } = view;
  const { busy, run } = useRun(onChange);
  if (!cancel || (cancel === 'ask' && order.cancelRequestedAt)) return null;
  const free = cancel === 'free';
  return (
    <div className="rounded-3xl border border-border p-4">
      <p className="text-sm text-slate-600">{providerBlocked ? 'Akun penyedia diblokir, jadi order ini bisa dibatalkan kapan saja.' : free ? 'Bisa dibatalkan gratis sampai batas trip.' : 'Batas sudah lewat. Pembatalan perlu persetujuan penyedia.'}</p>
      <ConfirmButton
        variant="destructive-outline"
        className="mt-2"
        disabled={busy}
        title={free ? 'Batalkan order ini?' : 'Kirim permintaan batal?'}
        description={free ? 'Order yang dibatalkan tidak bisa diaktifkan lagi.' : 'Penyedia yang memutuskan apakah order dibatalkan.'}
        confirmLabel={free ? 'Ya, batalkan' : 'Ya, kirim'}
        danger
        onConfirm={() => run(() => cancelFn({ data: { orderId: order.id } }), free ? 'Order dibatalkan' : 'Permintaan batal dikirim')}
      >
        {free ? 'Batalkan order' : 'Minta batal'}
      </ConfirmButton>
    </div>
  );
}

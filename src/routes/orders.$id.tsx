import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Clock, MapPin, MessageCircle, Package, Phone, Navigation, Scale, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { acceptFn, advanceFn, answerCancelFn, cancelFn, confirmReceivedFn, declineFn, getOrderFn, rateFn } from '@/backend/orders/functions';
import type { OrderView } from '@/backend/views';
import { BarangOrderPanel } from '@/components/barang/BarangOrderPanel';
import { Avatar, EmptyState, SafetyReminder, StarInput, StarRating } from '@/components/listing/display';
import { RouteLine } from '@/components/listing/TripCard';
import { formatDate, formatDateTime, formatKg, formatMoney, KIND_LABEL, todayKey, waDigits } from '@/components/listing/format';
import { SignedIn } from '@/components/listing/SignedIn';
import { useCatalog, type Catalog } from '@/components/listing/useCatalog';
import { ChatThread } from '@/components/orders/ChatThread';
import { HandoverDialog } from '@/components/orders/HandoverDialog';
import { OrderStatusBadge, OrderTimeline } from '@/components/orders/parts';
import { PaymentCard } from '@/components/orders/PaymentCard';
import { ReportButton } from '@/components/report/ReportDialog';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { Field, Textarea } from '@/components/ui/form';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { buyerCanCancelFreely, oneTapNext, STATUS_LABEL, STEPS } from '@/lib/domain/orders';
import { useIsMobile } from '@/hooks/useIsMobile';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

/**
 * One order for its buyer and its provider, both kinds (backlog 3.2, 3.4, 4.1, 4.2, 4.5, 4.8): the whole request
 * on one screen with the provider's actions, the timeline, payment, chat, cancel and stars. It refreshes itself,
 * so the buyer sees the provider's changes.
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
  const mobile = useIsMobile();
  const step = STEPS[order.kind].indexOf(order.status);
  // Phones: the buyer sees the item and its price inside "Detail request"; the provider keeps its card with the answer form.
  const itemInDetail = mobile && party !== 'provider' && order.kind === 'barang';
  const cats = catalog.categories;
  const label = (k: string) => cats.find((c) => c.key === k)?.label ?? k;
  const resi = order.trackingNumber && (
    <Tile label="Nomor resi" className={party === 'provider' ? undefined : 'bg-teal-50'}>
      <span className="num">{order.trackingNumber}</span>
    </Tile>
  );
  const weighEvents = view.events.filter((e) => e.type === 'weighed' || e.type === 'weight_corrected');
  const diff = order.actualKg != null && order.declaredKg != null ? Math.round((order.actualKg - order.declaredKg) * 10) / 10 : null;

  return (
    <div className="container max-w-5xl py-4 sm:py-6">
      <Link to="/orders" className="mb-3 inline-flex h-10 items-center gap-1.5 rounded-lg pr-2 text-sm font-semibold text-slate-500 hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Semua order
      </Link>
      {mobile ? (
      <header className="mb-4 rounded-3xl bg-white p-4 shadow-card">
        <p className="flex items-center justify-between gap-2 text-sm text-slate-500">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">{KIND_LABEL[order.kind]}</span>
          <span>{party === 'buyer' ? 'Order Anda' : `Dari ${view.buyer.name}`}</span>
        </p>
        <h1 className="mt-3 text-lg font-bold leading-6 tracking-tight text-navy sm:text-2xl">
          <Link to="/t/$code" params={{ code: trip.code }} className="hover:underline">
            {trip.title}
          </Link>
        </h1>
        <RouteLine from={trip.origin.city} to={trip.destination.city} className="mt-3" />
        <dl className="mt-3 grid grid-cols-2 divide-x divide-border rounded-xl bg-slate-50 py-3">
          <div className="flex items-center gap-2.5 px-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <Navigation className="h-3.5 w-3.5 fill-current" aria-hidden />
            </span>
            <div>
              <dt className="text-xs text-slate-500">Berangkat</dt>
              <dd className="num text-sm font-bold text-navy">{formatDate(trip.departureDate)}</dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <Clock className="h-3.5 w-3.5 !stroke-2" aria-hidden />
            </span>
            <div>
              <dt className="text-xs text-slate-500">Batas</dt>
              <dd className="num text-sm font-bold text-navy">{formatDate(trip.deadline)}</dd>
            </div>
          </div>
        </dl>
      </header>
      ) : (
      <header className="mb-5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
          {KIND_LABEL[order.kind]} · {party === 'buyer' ? 'Order Anda' : `Dari ${view.buyer.name}`}
          <OrderStatusBadge status={order.status} />
        </p>
        <h1 className="mt-1 text-2xl font-bold text-navy sm:text-3xl">
          <Link to="/t/$code" params={{ code: trip.code }} className="hover:underline">
            {trip.title}
          </Link>
        </h1>
        <p className="text-sm text-slate-600">
          {trip.origin.city} → {trip.destination.city} · berangkat {formatDate(trip.departureDate)} · batas {formatDate(trip.deadline)}
        </p>
      </header>
      )}

      <div className="grid gap-5 max-md:flex max-md:flex-col max-md:gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-5 max-md:contents max-md:space-y-0">
          <div className="max-md:order-1 md:contents">
            {party === 'provider' && <ProviderActions view={view} onChange={onChange} />}
            {party === 'buyer' && <BuyerStatus view={view} onChange={onChange} />}
          </div>
          {order.kind === 'barang' && !itemInDetail && (
            <div className="max-md:order-3">
              <BarangOrderPanel view={view} />
            </div>
          )}

          <Card className={cn('p-4 sm:p-5', party === 'provider' ? 'max-md:order-2' : 'max-md:order-5')}>
            <h2 className="text-lg font-bold text-navy">Detail request</h2>
            {mobile ? (
            <div className="mt-3 space-y-3 text-sm">
              {order.kind === 'bagasi' ? (
                <>
                  <dl className="grid grid-cols-2 gap-2">
                    <Tile label="Berat perkiraan">{formatKg(order.declaredKg)}</Tile>
                    <Tile label="Berat aktual" className="relative">
                      <span
                        data-testid="actual-kg"
                        className={cn(order.actualKg == null && party === 'provider' && 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FEF0D2] px-2 text-xs text-[#7A4A00] before:h-1.5 before:w-1.5 before:rounded-full before:bg-[#D98A00]')}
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
                  </dl>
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
                <BarangOrderPanel view={view} bare />
              ) : (
                <Tile label="Barang">
                  {view.item?.title ?? '-'} × {order.quantity}
                </Tile>
              )}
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
              <div className="border-t border-border pt-3">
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
            ) : (
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {order.kind === 'bagasi' ? (
                <>
                  <RowDesktop label="Berat perkiraan">{formatKg(order.declaredKg)}</RowDesktop>
                  <RowDesktop label="Berat aktual">
                    <span data-testid="actual-kg">{order.actualKg != null ? formatKg(order.actualKg) : 'Belum ditimbang'}</span>
                    {diff != null && diff !== 0 && (
                      <span className="block text-xs text-slate-500">
                        Selisih {diff > 0 ? '+' : ''}
                        {formatKg(diff)}
                      </span>
                    )}
                  </RowDesktop>
                  <RowDesktop label="Isi titipan">{(order.contents ?? []).map(label).join(', ') || '-'}</RowDesktop>
                </>
              ) : (
                <RowDesktop label="Barang">
                  {view.item?.title ?? '-'} × {order.quantity}
                </RowDesktop>
              )}
              <RowDesktop label="Penerima">
                {order.recipientName}
                <span className="block text-slate-600">{order.recipientPhone}</span>
                <span className="block whitespace-pre-line text-slate-600">{order.recipientAddress}</span>
              </RowDesktop>
              {order.note && <RowDesktop label="Catatan klien">{order.note}</RowDesktop>}
              {order.trackingNumber && (
                <RowDesktop label="Nomor resi">
                  <span className="num font-semibold">{order.trackingNumber}</span>
                </RowDesktop>
              )}
              {party === 'provider' && order.providerNotes && <RowDesktop label="Catatan Anda">{order.providerNotes}</RowDesktop>}
            </dl>
            )}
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

          <Card className="p-4 max-md:order-4 sm:p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-bold text-navy">Status</h2>
              {party === 'provider' && step >= 0 && (
                <p className="text-sm font-bold text-teal-700 md:hidden">
                  Langkah {step + 1} dari {STEPS[order.kind].length}
                </p>
              )}
            </div>
            <OrderTimeline kind={order.kind} status={order.status} events={view.events} />
          </Card>

          <div id="chat" className="scroll-mt-20 max-md:order-6">
            <ChatThread view={view} onChange={onChange} />
          </div>
        </div>

        <aside className="space-y-5 max-md:contents max-md:space-y-0">
          <div className={party === 'provider' ? 'max-md:order-3' : 'max-md:order-2'}>
            <PaymentCard view={view} catalog={catalog} onChange={onChange} />
          </div>
          <div className="max-md:order-3 empty:hidden">
            <RatingCard view={view} onChange={onChange} />
          </div>
          <div className="max-md:order-7 empty:hidden">
            <CancelCard view={view} onChange={onChange} />
          </div>
          <SafetyReminder text={catalog.texts.safety_reminder} className="max-md:order-8" />
          <div className="flex justify-end max-md:order-9">
            <ReportButton targetType="order" targetId={order.id} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function RowDesktop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-navy">{children}</dd>
    </div>
  );
}

function Tile({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rounded-xl bg-slate-50 px-3 py-2', className)}>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-bold text-navy">{children}</dd>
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
      <p className="flex items-center gap-1.5 text-[13px] text-slate-600 max-md:gap-3 max-md:rounded-xl max-md:bg-[#FEF3E0] max-md:p-2.5 max-md:text-[#7A4A00]">
        <span className="flex shrink-0 items-center justify-center max-md:h-7 max-md:w-7 max-md:rounded-full max-md:bg-[#FBD992]">
          <Clock className="h-4 w-4" aria-hidden />
        </span>
        <span>
          <span className="max-md:block max-md:font-bold">
            Ditahan sampai {formatDateTime(until)}
            <span className="max-md:hidden">.</span>
          </span>{' '}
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

/** What the buyer is waiting for, in one line. */
function BuyerStatus({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const { order } = view;
  const { busy, run } = useRun(onChange);
  const text: Partial<Record<typeof order.status, string>> = {
    requested: 'Menunggu jawaban penyedia.',
    accepted: order.kind === 'bagasi' ? 'Diterima. Serahkan titipan sebelum batas drop-off.' : 'Diterima. Penyedia akan membelikan barang.',
    dropped_off: 'Titipan sudah diserahkan. Menunggu ditimbang.',
    weighed: 'Sudah ditimbang. Cek tagihan dan bayar sesuai waktu yang disepakati.',
    bought: 'Barang sudah dibeli. Lihat bukti beli di bawah.',
    shipped: 'Dalam perjalanan.',
    delivered: 'Sampai. Beri bintang untuk penyedia.',
    declined: 'Request ditolak penyedia.',
    cancelled: 'Order dibatalkan.',
    expired: 'Penyedia tidak menjawab tepat waktu, jadi request kedaluwarsa.',
  };
  const steps = STEPS[order.kind];
  const idx = steps.indexOf(order.status);
  const provider = view.provider;
  return (
    <Card className="space-y-2 bg-teal-50 p-4 shadow-none ring-1 ring-teal-100 max-md:space-y-3 max-md:bg-white max-md:shadow-card max-md:ring-0">
      {idx >= 0 && (
        <p className="text-xs font-semibold text-teal-700 md:hidden">
          {STATUS_LABEL[order.status]} · langkah {idx + 1} dari {steps.length}
        </p>
      )}
      <p className="font-semibold text-navy max-md:text-lg max-md:font-bold max-md:leading-6 md:!mt-0">{text[order.status]}</p>
      {idx >= 0 && (
        <div className="flex gap-1.5 md:hidden" aria-hidden>
          {steps.map((st, i) => (
            <span key={st} className={cn('h-1.5 flex-1 rounded-full', i <= idx ? 'bg-teal-500' : 'bg-slate-200')} />
          ))}
        </div>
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
        <div className="flex items-center gap-3 border-t border-border pt-3 md:hidden">
          <Avatar name={provider.name} seed={provider.id} url={provider.avatarUrl} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-navy">{provider.name}</p>
            <p className="text-xs text-slate-500">Penyedia</p>
          </div>
          <Button asChild variant="soft" size="sm" className="h-10 px-4 text-[14px]">
            <a href="#chat">Kirim pesan</a>
          </Button>
        </div>
      )}
    </Card>
  );
}

/** The provider works the order here: answer the request, one-tap next, weigh, answer a late cancellation. */
function ProviderActions({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const { order, trip, buyer } = view;
  const mobile = useIsMobile();
  const { busy, run } = useRun(onChange);
  const [declining, setDeclining] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [weigh, setWeigh] = React.useState(false);
  const next = oneTapNext(order.kind, order.status);
  const canWeigh = order.kind === 'bagasi' && ['accepted', 'dropped_off', 'weighed'].includes(order.status);

  return (
    <Card className="space-y-3 p-4 sm:p-5 md:ring-2 md:ring-teal-500/40">
      <div className={cn('flex flex-wrap items-center justify-between gap-2', order.status !== 'requested' && 'max-md:grid')}>
        <h2 className="text-lg font-bold text-navy">{order.status === 'requested' ? 'Request baru' : 'Langkah berikutnya'}</h2>
        {buyer.phone && (
          <Button asChild variant="outline" size="sm" className={order.status === 'requested' ? undefined : 'max-md:w-full'}>
            <a href={`https://wa.me/${waDigits(buyer.phone)}`} target="_blank" rel="noreferrer noopener">
              <MessageCircle /> WhatsApp {buyer.name.split(' ')[0]}
            </a>
          </Button>
        )}
      </div>

      {order.status === 'requested' && (
        <>
          <p className={cn('text-sm text-slate-700', order.kind === 'bagasi' && 'max-md:sr-only')}>
            {order.kind === 'bagasi'
              ? `${buyer.name} ingin titip ${formatKg(order.declaredKg)} · perkiraan ${formatMoney(order.amountDue, order.currency)}. Sisa bagasi ${formatKg(trip.kg?.left)}.`
              : `${buyer.name} meminta ${view.item?.title ?? 'barang'} × ${order.quantity}.`}
          </p>
          {mobile && order.kind === 'bagasi' && (
            <dl className="grid grid-cols-3 gap-2.5" aria-hidden>
              <Tile label="Titip">{formatKg(order.declaredKg)}</Tile>
              <Tile label="Perkiraan">{formatMoney(order.amountDue, order.currency)}</Tile>
              <Tile label="Sisa bagasi">{formatKg(trip.kg?.left)}</Tile>
            </dl>
          )}
          <HoldNote until={order.holdExpiresAt} box />
          {order.kind === 'bagasi' && (
            <div className="flex flex-wrap gap-2 max-md:grid max-md:grid-cols-2">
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
          {order.kind === 'barang' && <p className="text-[13px] text-slate-500">Terima dengan harga final di bagian barang di bawah.</p>}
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
        <div className="rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
          <p className="text-sm font-semibold text-amber-900">Klien minta batal setelah batas. Setujui?</p>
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

      {order.status !== 'requested' && (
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
          {!next && !canWeigh && !(order.kind === 'barang' && order.status === 'accepted') && <p className="text-sm text-slate-600">Tidak ada langkah lagi untuk order ini.</p>}
        </div>
      )}
      {weigh && (
        <HandoverDialog
          orderId={order.id}
          declaredKg={order.declaredKg}
          actualKg={order.actualKg}
          pricePerKg={trip.pricePerKg}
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

/** Buyer cancels: free until the deadline; after it, the request goes to the provider (backlog 4.8). */
function CancelCard({ view, onChange }: { view: OrderView; onChange: () => void }) {
  const { order, trip, party } = view;
  const { busy, run } = useRun(onChange);
  if (party !== 'buyer' || !['requested', 'accepted'].includes(order.status) || order.cancelRequestedAt) return null;
  const free = buyerCanCancelFreely(order.status, trip.deadline, todayKey());
  return (
    <div className="rounded-3xl border border-border p-4">
      <p className="text-sm text-slate-600">{free ? 'Bisa dibatalkan gratis sampai batas trip.' : 'Batas sudah lewat. Pembatalan perlu persetujuan penyedia.'}</p>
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

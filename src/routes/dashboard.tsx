import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FileSpreadsheet, PlusCircle } from 'lucide-react';
import { myOrdersFn } from '@/backend/orders/functions';
import { myTripsFn } from '@/backend/trips/functions';
import { PageHeader } from '@/components/listing/display';
import { formatKg, formatMoney } from '@/components/listing/format';
import { KgPill } from '@/components/listing/TripCard';
import { SignedIn } from '@/components/listing/SignedIn';
import { OrderStatusBadge } from '@/components/orders/parts';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/misc';
import { isOpen } from '@/lib/domain/orders';

/**
 * Provider dashboard (kept from the demo): a few numbers and "Perlu tindakan" (requests to answer, proofs to
 * check, orders ready to ship). Everything else is in the inbox and the order sheets.
 */
export const Route = createFileRoute('/dashboard')({
  head: () => ({ meta: [{ title: 'Dasbor penyedia · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat dasbor penyedia.">
      <Dashboard />
    </SignedIn>
  ),
});

type Row = Awaited<ReturnType<typeof myOrdersFn>>[number];

function Dashboard() {
  const orders = useQuery({ queryKey: ['orders', 'provider'], queryFn: () => myOrdersFn({ data: { as: 'provider' } }), refetchInterval: 30_000 });
  const trips = useQuery({ queryKey: ['trips', 'mine'], queryFn: () => myTripsFn() });
  if (orders.isLoading || trips.isLoading)
    return (
      <div className="container max-w-4xl py-8">
        <Skeleton className="h-64" />
      </div>
    );
  const all = orders.data ?? [];
  const open = (trips.data ?? []).filter((t) => t.status === 'open');
  const pending = all.filter((o) => o.status === 'requested' || o.cancelRequestedAt);
  const proofs = all.filter((o) => o.hasProof && o.paymentStatus === 'unpaid' && isOpen(o.status));
  const ready = all.filter((o) => o.status === 'weighed' || o.status === 'bought');
  const unpaid = all.filter((o) => o.paymentStatus === 'unpaid' && isOpen(o.status) && o.status !== 'requested');
  const delivered = all.filter((o) => o.status === 'delivered').length;
  const kgLeft = open.reduce((s, t) => s + (t.kg?.left ?? 0), 0);

  return (
    <div className="container max-w-4xl py-6 sm:py-8">
      <PageHeader
        title="Dasbor penyedia"
        actions={
          <Button asChild>
            <Link to="/trips/new">
              <PlusCircle /> Pasang trip
            </Link>
          </Button>
        }
      />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Trip buka" value={String(open.length)} />
        <Kpi label="Kg tersisa" value={formatKg(kgLeft)} />
        <Kpi label="Belum bayar" value={String(unpaid.length)} />
        <Kpi label="Order selesai" value={String(delivered)} />
      </dl>

      <h2 className="mb-3 mt-8 text-xl font-semibold text-navy max-md:text-lg">Perlu tindakan</h2>
      <div className="grid gap-4 max-md:grid-cols-1 md:grid-cols-3">
        <ActionList title="Request menunggu jawaban" empty="Tidak ada request baru." rows={pending} />
        <ActionList title="Bukti bayar untuk dicek" empty="Tidak ada bukti baru." rows={proofs} />
        <ActionList title="Siap dikirim" empty="Belum ada yang siap dikirim." rows={ready} />
      </div>

      {open.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-xl font-semibold text-navy max-md:text-lg">Lembar order</h2>
          <ul className="grid gap-3 max-sm:grid-cols-1 sm:grid-cols-2">
            {open.map((t) => (
              <li key={t.id}>
                <Link to="/trips/$id/sheet" params={{ id: t.id }} className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-card transition hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
                  <FileSpreadsheet className="h-5 w-5 shrink-0 text-teal-700 max-md:h-6 max-md:w-6" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-navy">{t.title}</span>
                    {t.kg && <KgPill left={t.kg.left} total={t.totalKg} className="mt-1 py-0.5 md:hidden" />}
                    <span className={`num text-xs text-slate-500${t.kg ? ' max-md:hidden' : ''}`}>{t.kg ? `sisa ${formatKg(t.kg.left)}` : `${t.items.length} barang`}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-card">
      <dt className="text-xs text-slate-500  max-md:text-[13px]">{label}</dt>
      <dd className="num text-2xl font-bold text-navy max-md:text-[28px] max-md:leading-9">{value}</dd>
    </div>
  );
}

function ActionList({ title, empty, rows }: { title: string; empty: string; rows: Row[] }) {
  return (
    <Card className="p-4">
      <h3 className="flex items-center justify-between text-sm font-semibold text-navy max-md:font-bold">
        {title} <span className="num rounded-full bg-slate-100 px-2 text-xs max-md:py-0.5">{rows.length}</span>
      </h3>
      {rows.length ? (
        <ul className="mt-2 divide-y divide-border">
          {rows.slice(0, 6).map((o) => (
            <li key={o.id}>
              <Link to="/orders/$id" params={{ id: o.id }} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:underline">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-navy">{o.buyerName}</span>
                  <span className="block truncate text-xs text-slate-500">{o.tripTitle}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <OrderStatusBadge status={o.status} />
                  <span className="num text-xs text-slate-500">{formatMoney(o.amountDue, o.currency)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate-500">{empty}</p>
      )}
      {rows.length > 6 && (
        <Link to="/orders" className="mt-2 block text-sm font-semibold text-teal-700 hover:underline">
          Lihat semua
        </Link>
      )}
    </Card>
  );
}

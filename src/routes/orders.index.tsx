import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { myOrdersFn } from '@/backend/orders/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { formatDateTime, formatKg, formatMoney } from '@/components/listing/format';
import { SignedIn } from '@/components/listing/SignedIn';
import { OrderStatusBadge, PaymentBadge } from '@/components/orders/parts';
import { Button } from '@/components/ui/button';
import { Card, Skeleton, Tabs } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import { isOpen } from '@/lib/domain/orders';

/**
 * Orders in one place (flows: "One place for orders"). As a client: my requests. As a provider: every request on
 * my trips, newest first. Opens on the side the header switch (useMe().user.mode) is on.
 */
export const Route = createFileRoute('/orders/')({
  head: () => ({ meta: [{ title: 'Order · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat order Anda.">
      <Orders />
    </SignedIn>
  ),
});

type Side = 'buyer' | 'provider';

function Orders() {
  const { user } = useMe();
  const [side, setSide] = React.useState<Side>(user?.mode === 'provider' ? 'provider' : 'buyer');
  React.useEffect(() => setSide(user?.mode === 'provider' ? 'provider' : 'buyer'), [user?.mode]);
  const [show, setShow] = React.useState<'open' | 'all'>('open');
  const q = useQuery({ queryKey: ['orders', side], queryFn: () => myOrdersFn({ data: { as: side } }), refetchInterval: 30_000 });
  const all = q.data ?? [];
  const list = show === 'open' ? all.filter((o) => isOpen(o.status)) : all;

  return (
    <div className="container max-w-3xl py-6 sm:py-8">
      <PageHeader
        title={side === 'provider' ? 'Request masuk' : 'Order saya'}
        actions={
          side === 'provider' ? (
            <Button asChild variant="outline">
              <Link to="/dashboard">Dasbor</Link>
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <Tabs
          label="Sisi"
          value={side}
          onChange={setSide}
          items={[
            { value: 'buyer', label: 'Sebagai klien' },
            { value: 'provider', label: 'Sebagai penyedia' },
          ]}
        />
        <Tabs
          label="Tampilkan"
          value={show}
          onChange={setShow}
          items={[
            { value: 'open', label: 'Berjalan', count: all.filter((o) => isOpen(o.status)).length },
            { value: 'all', label: 'Semua', count: all.length },
          ]}
        />
      </div>
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : list.length ? (
        <ul className="space-y-3">
          {list.map((o) => (
            <li key={o.id}>
              <Link to="/orders/$id" params={{ id: o.id }} className="block rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
                <Card className="flex items-start justify-between gap-3 p-4 transition hover:shadow-lift">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy">{side === 'provider' ? o.buyerName : o.tripTitle}</p>
                    <p className="truncate text-sm text-slate-600">
                      {side === 'provider' ? `${o.tripTitle} · ` : ''}
                      {o.kind === 'bagasi' ? formatKg(o.actualKg ?? o.declaredKg) : `${o.itemTitle ?? 'Barang'} × ${o.quantity}`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDateTime(o.updatedAt)}
                      {o.cancelRequestedAt && ' · minta batal'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <OrderStatusBadge status={o.status} />
                    {!['requested', 'declined', 'cancelled', 'expired'].includes(o.status) && <PaymentBadge status={o.paymentStatus} />}
                    <span className="num text-xs text-slate-600">{formatMoney(o.amountDue, o.currency)}</span>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<Inbox />}
          title={show === 'open' ? 'Tidak ada order berjalan' : 'Belum ada order'}
          description={side === 'provider' ? 'Bagikan link trip Anda supaya request masuk.' : 'Cari trip, lalu kirim request.'}
          action={
            <Button asChild>
              {side === 'provider' ? <Link to="/trips">Trip saya</Link> : <Link to="/explore">Cari trip</Link>}
            </Button>
          }
        />
      )}
    </div>
  );
}

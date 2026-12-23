import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { z } from 'zod';
import { myOrdersFn } from '@/backend/orders/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { SignedIn } from '@/components/listing/SignedIn';
import { OrderCard, type OrderRow } from '@/components/orders/OrderCard';
import { byTask, type Side } from '@/components/orders/task';
import { Button } from '@/components/ui/button';
import { Skeleton, Tabs } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import { isOpen } from '@/lib/domain/orders';

/**
 * Orders in one place (flows: "One place for orders"): what waits on the reader first, then what waits on the other side.
 * Opens on the side of the header switch (useMe().user.mode); `as` and `show` in the address pick another view.
 */
export const Route = createFileRoute('/orders/')({
  validateSearch: z.object({ as: z.enum(['buyer', 'provider']).optional().catch(undefined), show: z.enum(['open', 'all']).optional().catch(undefined) }),
  head: () => ({ meta: [{ title: 'Order · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat order Anda.">
      <Orders />
    </SignedIn>
  ),
});

function Orders() {
  const { user, providerGaps } = useMe();
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const home: Side = user?.mode === 'provider' ? 'provider' : 'buyer';
  const side = s.as ?? home;
  const show = s.show ?? 'open';
  const q = useQuery({ queryKey: ['orders', side], queryFn: () => myOrdersFn({ data: { as: side } }), refetchInterval: 30_000 });
  const all = q.data ?? [];
  const open = all.filter((o) => isOpen(o.status));
  const { mine, waiting } = byTask(open, side);
  // Only a provider has a second side to look at.
  const twoSides = home === 'provider' || !providerGaps.length;

  return (
    <div className="container max-w-5xl py-6 sm:py-8">
      <PageHeader title={side === 'provider' ? 'Request masuk' : 'Order saya'} />
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:justify-between">
        <Tabs
          label="Tampilkan"
          className="sm:w-72"
          value={show}
          onChange={(v) => navigate({ search: (p) => ({ ...p, show: v === 'open' ? undefined : v }), replace: true })}
          items={[
            { value: 'open', label: 'Berjalan', count: open.length },
            { value: 'all', label: 'Semua', count: all.length },
          ]}
        />
        {twoSides && (
          <Tabs
            label="Sisi"
            className="sm:w-80"
            value={side}
            onChange={(v) => navigate({ search: (p) => ({ ...p, as: v === home ? undefined : v }), replace: true })}
            items={[
              { value: 'buyer', label: 'Sebagai klien' },
              { value: 'provider', label: 'Sebagai penyedia' },
            ]}
          />
        )}
      </div>
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : show === 'all' && all.length ? (
        <List orders={all} side={side} />
      ) : show === 'open' && open.length ? (
        <div className="space-y-8">
          <Group title="Perlu tindakan Anda" orders={mine} side={side} />
          <Group title={side === 'provider' ? 'Menunggu klien' : 'Menunggu penyedia'} orders={waiting} side={side} />
        </div>
      ) : (
        <EmptyState
          icon={<Inbox />}
          title={all.length ? 'Tidak ada order berjalan' : 'Belum ada order'}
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

function Group({ title, orders, side }: { title: string; orders: OrderRow[]; side: Side }) {
  if (!orders.length) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-lg font-bold text-navy">
        {title} <span className="num font-normal text-slate-500">{orders.length}</span>
      </h2>
      <List orders={orders} side={side} />
    </section>
  );
}

function List({ orders, side }: { orders: OrderRow[]; side: Side }) {
  return (
    <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {orders.map((o) => (
        <li key={o.id} className="min-w-0">
          <OrderCard order={o} side={side} />
        </li>
      ))}
    </ul>
  );
}

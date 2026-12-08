import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getOrderFn, myOrdersFn } from '@/backend/orders/functions';
import { getTripByCodeFn } from '@/backend/trips/functions';
import { BarangOrderPanel } from '@/components/barang/BarangOrderPanel';
import { CategoryEditor } from '@/components/barang/CategoryEditor';
import { TripItems } from '@/components/barang/TripItems';
import { Select } from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';

/**
 * TEMPORARY, test site only: previews workstream B's Barang components before the trip page (/t/$code) and the
 * order page (/orders/$id) mount them. Remove after the merge.
 */
export const Route = createFileRoute('/dev/barang')({
  head: () => ({ meta: [{ title: 'Pratinjau Barang · situs uji' }, { name: 'robots', content: 'noindex' }] }),
  component: Preview,
});

function Preview() {
  const { user, demoMode } = useMe();
  const trip = useQuery({ queryKey: ['trip', 'JEDCGK01'], queryFn: () => getTripByCodeFn({ data: { code: 'JEDCGK01' } }), enabled: demoMode });
  const asBuyer = useQuery({ queryKey: ['orders', 'buyer'], queryFn: () => myOrdersFn({ data: { as: 'buyer' } }), enabled: !!user && demoMode });
  const asProvider = useQuery({ queryKey: ['orders', 'provider'], queryFn: () => myOrdersFn({ data: { as: 'provider' } }), enabled: !!user && demoMode });
  const orders = [...(asBuyer.data ?? []), ...(asProvider.data ?? [])].filter((o) => o.kind === 'barang');
  const [orderId, setOrderId] = React.useState('');
  const chosen = orderId || orders[0]?.id || '';
  const order = useQuery({ queryKey: ['order', chosen], queryFn: () => getOrderFn({ data: { orderId: chosen } }), enabled: !!chosen });

  if (!demoMode) return <div className="container py-12">Tidak tersedia.</div>;
  return (
    <div className="container max-w-3xl space-y-8 py-8">
      <section className="space-y-3">
        <h1 className="text-2xl font-extrabold">Pratinjau Barang (sementara)</h1>
        {trip.data ? (
          <>
            <p className="text-sm text-slate-500">
              Trip {trip.data.trip.code} · {trip.data.trip.title} · <a className="underline" href={`/trips/${trip.data.trip.id}/items`}>kelola barang</a>
            </p>
            <TripItems trip={trip.data.trip} />
          </>
        ) : (
          <p>Memuat trip JEDCGK01…</p>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">Order Barang</h2>
        {!user ? (
          <p>Masuk dengan akun demo untuk melihat order.</p>
        ) : !orders.length ? (
          <p>Belum ada order Barang untuk akun ini.</p>
        ) : (
          <Select value={chosen} onChange={(e) => setOrderId(e.target.value)} aria-label="Order">
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.itemTitle} · {o.buyerName} · {o.status}
              </option>
            ))}
          </Select>
        )}
        {order.data && (
          <>
            <p className="text-sm text-slate-500">
              Anda: {order.data.party} · status {order.data.order.status}
            </p>
            <BarangOrderPanel view={order.data} />
          </>
        )}
      </section>
      {user?.role === 'admin' && (
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold">Kategori (admin)</h2>
          <CategoryEditor />
        </section>
      )}
    </div>
  );
}

import type * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChartColumn, CheckCircle2, ChevronRight, PlusCircle } from 'lucide-react';
import { myOrdersFn } from '@/backend/orders/functions';
import { myTripsFn } from '@/backend/trips/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { formatDateShort, formatKg } from '@/components/listing/format';
import { SignedIn } from '@/components/listing/SignedIn';
import { OrderCard } from '@/components/orders/OrderCard';
import { byTask } from '@/components/orders/task';
import { usePlan } from '@/components/plans/PlanStrip';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { isOpen } from '@/lib/domain/orders';

/**
 * Provider dashboard: one list of everything that waits on the provider, most urgent first, beside the open trips with
 * their capacity and a few numbers that each lead to the list behind them.
 */
export const Route = createFileRoute('/dashboard')({
  head: () => ({ meta: [{ title: 'Dashboard · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat dashboard penyedia.">
      <Dashboard />
    </SignedIn>
  ),
});

const SHOWN = 8;
const ROW =
  'group flex min-h-12 items-center gap-3 px-4 text-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500';

function Dashboard() {
  const orders = useQuery({ queryKey: ['orders', 'provider'], queryFn: () => myOrdersFn({ data: { as: 'provider' } }), refetchInterval: 30_000 });
  const trips = useQuery({ queryKey: ['trips', 'mine'], queryFn: () => myTripsFn() });
  const plan = usePlan().data;
  if (orders.isLoading || trips.isLoading)
    return (
      <div className="container py-8">
        <Skeleton className="h-64" />
      </div>
    );
  const all = orders.data ?? [];
  const { mine, waiting } = byTask(
    all.filter((o) => isOpen(o.status)),
    'provider',
  );
  const open = (trips.data ?? []).filter((t) => t.status === 'open' && !t.removedAt);
  const unpaid = all.filter((o) => o.paymentStatus === 'unpaid' && isOpen(o.status) && o.status !== 'requested').length;
  const delivered = all.filter((o) => o.status === 'delivered').length;

  return (
    <div className="container py-6 sm:py-8">
      <PageHeader
        title="Dashboard"
        actions={
          <Button asChild>
            <Link to="/trips/new">
              <PlusCircle /> Pasang trip
            </Link>
          </Button>
        }
      />
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <section aria-labelledby="todo-title" className="min-w-0">
          <SectionTitle id="todo-title" count={mine.length}>
            Perlu tindakan Anda
          </SectionTitle>
          {mine.length ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {mine.slice(0, SHOWN).map((o) => (
                <li key={o.id} className="min-w-0">
                  <OrderCard order={o} side="provider" />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<CheckCircle2 />} title="Semua beres" description={waiting.length ? `${waiting.length} order menunggu klien.` : 'Request baru muncul di sini.'} />
          )}
          {mine.length > SHOWN && (
            <Link to="/orders" className="mt-3 inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-teal-700 hover:underline">
              Lihat semua ({mine.length}) <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </section>

        <div className="min-w-0 space-y-8">
          <section aria-labelledby="open-title">
            <SectionTitle id="open-title" count={open.length}>
              Trip buka
            </SectionTitle>
            {open.length ? (
              <Card className="divide-y divide-border overflow-hidden">
                {open.map((t) => (
                  <Link key={t.id} to="/trips/$id/sheet" params={{ id: t.id }} className="group flex items-center gap-3 p-4 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-navy">{t.title}</span>
                      <span className="num mt-0.5 block text-[13px] text-slate-500">
                        Berangkat {formatDateShort(t.departureDate)} · {t.kg ? `sisa ${formatKg(t.kg.left)} dari ${formatKg(t.totalKg)}` : `${t.items.length} barang`}
                      </span>
                      {t.kg && t.totalKg ? (
                        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden>
                          <span className="block h-full rounded-full bg-teal-500" style={{ width: `${Math.max(0, Math.min(100, (t.kg.left / t.totalKg) * 100))}%` }} />
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                ))}
              </Card>
            ) : (
              <p className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-600">Belum ada trip yang buka.</p>
            )}
          </section>

          <section aria-labelledby="numbers-title">
            <SectionTitle id="numbers-title">Ringkasan</SectionTitle>
            <Card className="divide-y divide-border overflow-hidden">
              <NumberRow label="Menunggu klien" value={waiting.length} show="open" />
              <NumberRow label="Belum dibayar" value={unpaid} show="open" />
              <NumberRow label="Order selesai" value={delivered} show="all" />
              {plan?.enabled && (
                <Link to="/statistik" className={ROW}>
                  <ChartColumn className="h-[18px] w-[18px] text-teal-700" aria-hidden />
                  <span className="flex-1 font-semibold text-navy">Statistik</span>
                  {!plan.proUntil && <Badge>Pro</Badge>}
                  <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              )}
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ id, count, children }: { id: string; count?: number; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mb-3 text-lg font-bold text-navy">
      {children} {count != null && <span className="num font-normal text-slate-500">{count}</span>}
    </h2>
  );
}

function NumberRow({ label, value, show }: { label: string; value: number; show: 'open' | 'all' }) {
  return (
    <Link
      to="/orders"
      search={{ as: 'provider', show: show === 'all' ? 'all' : undefined }}
      className={ROW}
    >
      <span className="flex-1 text-slate-600">{label}</span>
      <span className="num text-lg font-bold text-navy">{value}</span>
      <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

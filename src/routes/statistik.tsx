import type * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChartColumn, Check, Crown, PlusCircle } from 'lucide-react';
import { z } from 'zod';
import { providerStatsFn } from '@/backend/plans/functions';
import { STATS_PERIODS } from '@/backend/plans/input';
import type { ProviderStats } from '@/backend/plans/stats';
import { catalogFn } from '@/backend/trips/functions';
import { formatDate, formatIdr } from '@/components/layout/format';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { formatMoney } from '@/components/listing/format';
import { SignedIn } from '@/components/listing/SignedIn';
import { DayChart } from '@/components/plans/DayChart';
import { usePlan } from '@/components/plans/PlanStrip';
import { Button } from '@/components/ui/button';
import { Card, Skeleton, Tabs } from '@/components/ui/misc';
import { PLANS } from '@/lib/domain/plans';
import { cn } from '@/lib/utils';

/**
 * Statistics for Jastiper Pro: are trips seen, do views become requests, do requests become orders, and which trip does
 * best. The server gives numbers to an active Pro only (src/backend/plans/stats.ts); others see what Pro adds.
 */
export const Route = createFileRoute('/statistik')({
  validateSearch: z.object({ days: z.literal(STATS_PERIODS).optional().catch(undefined) }),
  head: () => ({ meta: [{ title: 'Statistik · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat statistik Anda.">
      <Statistics />
    </SignedIn>
  ),
});

type Period = (typeof STATS_PERIODS)[number];
const PERIOD: Record<Period, { label: string; before: string }> = {
  7: { label: '7 hari', before: '7 hari sebelumnya' },
  30: { label: '30 hari', before: '30 hari sebelumnya' },
  84: { label: '12 minggu', before: '12 minggu sebelumnya' },
};

function Statistics() {
  const days: Period = Route.useSearch().days ?? 30;
  const navigate = useNavigate({ from: '/statistik' });
  const plan = usePlan();
  const isPro = !!plan.data?.proUntil && plan.data.enabled;
  const stats = useQuery({
    queryKey: ['my-plan', 'stats', days],
    queryFn: () => providerStatsFn({ data: { days } }),
    enabled: isPro,
    placeholderData: keepPreviousData,
  });
  const s = stats.data;

  return (
    <div className="container max-w-5xl py-4 sm:py-6">
      <Link to="/dashboard" className="mb-1 inline-flex h-10 items-center gap-1.5 rounded-lg pr-2 text-sm font-semibold text-slate-500 hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
      </Link>
      <PageHeader
        title="Statistik"
        description={
          isPro && (
            <>
              Pro sampai {formatDate(plan.data!.proUntil!)} ·{' '}
              <Link to="/harga" className="font-semibold text-teal-700 hover:underline">
                Perpanjang
              </Link>
            </>
          )
        }
        actions={
          isPro && (
            <Tabs
              label="Periode"
              value={String(days)}
              onChange={(d) => navigate({ search: { days: STATS_PERIODS.find((p) => String(p) === d && p !== 30) }, replace: true })}
              items={STATS_PERIODS.map((p) => ({ value: String(p), label: PERIOD[p].label }))}
            />
          )
        }
      />
      {plan.isLoading || (isPro && stats.isLoading) ? (
        <Skeleton className="h-96" />
      ) : !isPro ? (
        <Locked enabled={!!plan.data?.enabled} />
      ) : !s ? (
        <EmptyState icon={<ChartColumn />} title="Statistik belum bisa dimuat" action={<Button onClick={() => stats.refetch()}>Coba lagi</Button>} />
      ) : !s.perTrip.length && !s.requests && !s.views ? (
        <EmptyState
          icon={<ChartColumn />}
          title="Belum ada angka di periode ini"
          description="Angka muncul setelah trip Anda buka dan dilihat orang."
          action={
            <Button asChild>
              <Link to="/trips/new">
                <PlusCircle /> Pasang trip
              </Link>
            </Button>
          }
        />
      ) : (
        <Numbers s={s} before={PERIOD[days].before} stale={stats.isPlaceholderData} />
      )}
    </div>
  );
}

function Numbers({ s, before, stale }: { s: ProviderStats; before: string; stale: boolean }) {
  const [main, ...others] = s.paid;
  return (
    <div className={cn('space-y-4 transition-opacity md:space-y-5', stale && 'opacity-60')} aria-busy={stale}>
      <dl className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Tile label="Dilihat" value={num(s.views)} note={`${num(s.viewsBefore)} di ${before}`} />
        <Tile label="Request" value={num(s.requests)} note={`${num(s.requestsBefore)} di ${before}`} />
        <Tile
          label="Dibayar klien"
          value={main ? formatMoney(main.amount, main.currency) : '0'}
          note={others.length ? `dan ${others.map((p) => formatMoney(p.amount, p.currency)).join(', ')}` : main ? 'Order yang ditandai dibayar' : 'Belum ada yang ditandai dibayar'}
        />
        <Tile
          label="Waktu jawab"
          value={s.answerMinutes == null ? '-' : duration(s.answerMinutes)}
          note={s.expired ? `${s.expired} request kedaluwarsa tanpa jawaban` : s.answerMinutes == null ? 'Belum ada yang dijawab' : 'Separuh request dijawab lebih cepat'}
          warn={s.expired > 0}
        />
      </dl>

      <Section title={s.days > 31 ? 'Dilihat per minggu' : 'Dilihat per hari'}>
        <DayChart perDay={s.perDay} />
        {s.shares > 0 && <p className="mt-1 text-[13px] text-slate-500">Link trip dibagikan {num(s.shares)} kali.</p>}
      </Section>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <Section title="Dari request ke order">
          {s.requests ? (
            <>
              <Bars
                rows={[
                  { label: 'Request', n: s.requests },
                  { label: 'Diterima', n: s.accepted },
                  { label: 'Sampai', n: s.delivered },
                ]}
              />
              <p className="mt-4 text-[13px] text-slate-600">
                {s.views > 0 && `${rate(s.requests, s.views)} request per 100 kali dilihat. `}
                {ended(s)}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-600">Belum ada request di periode ini.</p>
          )}
        </Section>
        <Categories list={s.categories} />
      </div>

      <Section title="Per trip">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500">
            <tr className="[&>th]:pb-2 [&>th]:font-medium">
              <th className="text-left">Trip</th>
              <th className="pl-3 text-right">Dilihat</th>
              <th className="pl-3 text-right">Request</th>
              <th className="pl-3 text-right max-md:hidden">Diterima</th>
              <th className="pl-3 text-right max-md:hidden">Dibagikan</th>
              <th className="pl-3 text-right max-md:hidden">Dibayar</th>
            </tr>
          </thead>
          <tbody className="num divide-y divide-border border-t border-border text-navy">
            {s.perTrip.map((t) => (
              <tr key={t.id} className="[&>td]:py-3 [&>td]:pl-3 [&>td]:text-right">
                <th scope="row" className="py-1.5 text-left font-semibold">
                  <Link to="/trips/$id/sheet" params={{ id: t.id }} className="flex min-h-9 flex-col justify-center rounded-lg hover:text-teal-700 hover:underline">
                    <span className="line-clamp-2">{t.title}</span>
                    <span className="text-xs font-normal text-slate-500 md:hidden">
                      {t.accepted} diterima{t.paid > 0 && ` · dibayar ${formatMoney(t.paid, t.currency)}`}
                    </span>
                  </Link>
                </th>
                <td>{num(t.views)}</td>
                <td>{num(t.requests)}</td>
                <td className="max-md:hidden">{num(t.accepted)}</td>
                <td className="max-md:hidden">{num(t.shares)}</td>
                <td className="whitespace-nowrap max-md:hidden">{t.paid > 0 ? formatMoney(t.paid, t.currency) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </div>
  );
}

const num = (n: number) => new Intl.NumberFormat('id-ID').format(n);
const rate = (part: number, whole: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format((part / whole) * 100);

function duration(minutes: number) {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} menit`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} jam` : `${Math.round(hours / 24)} hari`;
}

/** Requests that did not become an order, by reason. */
function ended(s: ProviderStats) {
  const parts = [s.declined && `${s.declined} ditolak`, s.cancelled && `${s.cancelled} dibatalkan`, s.expired && `${s.expired} kedaluwarsa`].filter(Boolean);
  return parts.length ? `Tidak lanjut: ${parts.join(', ')}.` : '';
}

function Tile({ label, value, note, warn }: { label: string; value: string; note: string; warn?: boolean }) {
  return (
    <Card className="flex min-w-0 flex-col p-4">
      <dt className="text-[13px] text-slate-600">{label}</dt>
      <dd className="mt-1 break-words text-2xl font-bold leading-8 text-navy max-[359px]:text-xl">{value}</dd>
      <dd className={cn('mt-1 text-xs', warn ? 'font-semibold text-warn-700' : 'text-slate-500')}>{note}</dd>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="min-w-0 p-4 md:p-5">
      <h2 className="mb-3 text-lg font-bold text-navy">{title}</h2>
      {children}
    </Card>
  );
}

/** Horizontal bars with the count at the end, measured against the largest. */
function Bars({ rows }: { rows: { label: string; n: number }[] }) {
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <p className="flex items-baseline justify-between gap-3 text-sm text-slate-600">
            {r.label} <span className="num font-bold text-navy">{num(r.n)}</span>
          </p>
          <span className="mt-1 block h-2" aria-hidden>
            <span className="block h-full rounded-r bg-teal-600" style={{ width: `${(r.n / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Categories({ list }: { list: ProviderStats['categories'] }) {
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => catalogFn() });
  const label = (key: string) => catalog.data?.categories.find((c) => c.key === key)?.label ?? key;
  return (
    <Section title="Paling banyak diminta">
      {list.length ? <Bars rows={list.map((c) => ({ label: label(c.key), n: c.n }))} /> : <p className="text-sm text-slate-600">Kategori muncul setelah ada request.</p>}
    </Section>
  );
}

const ANSWERS = ['Berapa kali trip Anda dilihat, per hari dan per trip', 'Berapa request yang jadi order, dan kenapa sisanya tidak', 'Kategori yang paling banyak diminta klien', 'Seberapa cepat Anda menjawab, dan jumlah yang sudah dibayar'];

function Locked({ enabled }: { enabled: boolean }) {
  if (!enabled) return <EmptyState icon={<ChartColumn />} title="Statistik belum tersedia" description="Statistik adalah bagian dari Jastiper Pro, dan paket berbayar belum dibuka." />;
  return (
    <Card className="max-w-xl p-5 md:p-6">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
        <Crown className="h-5 w-5" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-bold text-navy">Bagian dari {PLANS.pro.name}</h2>
      <ul className="mt-3 space-y-2 text-sm text-slate-700">
        {ANSWERS.map((a) => (
          <li key={a} className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden /> {a}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-slate-500">Angka lama tetap terhitung, juga dari sebelum Anda berlangganan.</p>
      <Button asChild className="mt-5 max-md:w-full">
        <Link to="/harga">
          Lihat Pro, {formatIdr(PLANS.pro.priceIdr)} {PLANS.pro.unit}
        </Link>
      </Button>
    </Card>
  );
}

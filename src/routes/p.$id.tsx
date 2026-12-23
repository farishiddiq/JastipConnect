import { createFileRoute, Link } from '@tanstack/react-router';
import { Plane, UserX } from 'lucide-react';
import { getProviderFn } from '@/backend/trips/functions';
import { EmptyState, ProviderSummary } from '@/components/listing/display';
import { TripGrid } from '@/components/listing/TripCard';
import { ReportButton } from '@/components/report/ReportDialog';
import { Button } from '@/components/ui/button';
import { useMe } from '@/hooks/useMe';

/** A provider's public profile behind the clean link /p/<id> (backlog 4.3, 4.5, 1.6, 4.11). No contact details. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute('/p/$id')({
  loader: async ({ params }) => (UUID.test(params.id) ? getProviderFn({ data: { userId: params.id } }) : null),
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: 'Profil tidak ditemukan · JastipConnect' }, { name: 'robots', content: 'noindex' }] };
    const p = loaderData.provider!;
    const description = `${p.city ? `${p.city} · ` : ''}${loaderData.trips.length} trip terbuka${p.ratingCount ? ` · ${(p.rating ?? 0).toFixed(1)} dari 5 (${p.ratingCount} rating)` : ''}`;
    return {
      meta: [
        { title: `${p.name} · JastipConnect` },
        { name: 'description', content: description },
        { property: 'og:title', content: `${p.name} di JastipConnect` },
        { property: 'og:description', content: description },
        { property: 'og:image', content: `${loaderData.siteUrl}/images/luggage.webp` },
        { property: 'og:url', content: `${loaderData.siteUrl}/p/${p.id}` },
      ],
    };
  },
  component: ProviderPage,
});

function ProviderPage() {
  const data = Route.useLoaderData();
  const { user } = useMe();
  if (!data?.provider)
    return (
      <div className="container max-w-lg py-16">
        <EmptyState
          page
          icon={<UserX />}
          title="Profil tidak ditemukan"
          action={
            <Button asChild>
              <Link to="/explore">Cari trip</Link>
            </Button>
          }
        />
      </div>
    );
  const p = data.provider;
  return (
    <div className="container max-w-5xl py-6 sm:py-8">
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside>
          <div className="rounded-3xl bg-white p-4 shadow-card lg:sticky lg:top-24 lg:p-5">
            <ProviderSummary provider={p} link={false} heading className="rounded-none bg-transparent p-0 shadow-none" />
            {p.bio && <p className="mt-4 whitespace-pre-line text-sm text-slate-700">{p.bio}</p>}
            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="text-xs text-slate-500">Bergabung</dt>
                <dd className="text-sm font-bold text-navy">{new Date(p.memberSince).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="text-xs text-slate-500">Order selesai</dt>
                <dd className="num text-sm font-bold text-navy">{p.completedOrders} order</dd>
              </div>
            </dl>
            {user?.id !== p.id && (
              <div className="mt-3 border-t border-border pt-2">
                <ReportButton targetType="user" targetId={p.id} />
              </div>
            )}
          </div>
        </aside>
        <section aria-labelledby="trips-title">
          <h2 id="trips-title" className="mb-4 text-lg font-bold text-navy md:text-xl">
            Trip terbuka <span className="num font-normal text-slate-500">{data.trips.length}</span>
          </h2>
          {data.trips.length ? <TripGrid trips={data.trips} className="lg:!grid-cols-2" /> : <EmptyState icon={<Plane />} title="Belum ada trip terbuka" />}
        </section>
      </div>
    </div>
  );
}

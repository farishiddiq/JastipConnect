import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Ban, Clock, FileSpreadsheet, Package, Pencil, PlaneLanding, PlaneTakeoff, StickyNote, Wallet } from 'lucide-react';
import { getTripByCodeFn } from '@/backend/trips/functions';
import type { PublicTrip } from '@/backend/views';
import { TripItems } from '@/components/barang/TripItems';
import { BagasiRequestDialog, emptyDraft, type BagasiDraft } from '@/components/listing/BagasiRequestForm';
import { EmptyState, FactRows, HowItWorks, PlainText, ProviderSummary, SafetyReminder, TripBadges, ViewCount } from '@/components/listing/display';
import { coverFor, countryName, formatCountdown, formatDate, formatKg, formatMoney, KIND_LABEL, TRIP_STATUS_LABEL } from '@/components/listing/format';
import { LuggageMeter } from '@/components/listing/LuggageMeter';
import { RouteLine } from '@/components/listing/TripCard';
import { ShareTripButton } from '@/components/listing/ShareTrip';
import { useCatalog } from '@/components/listing/useCatalog';
import { ReportButton } from '@/components/report/ReportDialog';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import { takeRequestDraft } from '@/lib/draft';
import { cn } from '@/lib/utils';

/**
 * The listing behind the clean link /t/<code> (backlog 4.3): opens without login, shows the current kg left on
 * every load (3.1), and renders its WhatsApp preview card on the server from the loader data.
 */
const CODE = /^[A-Z0-9x]{4,12}$/i;

export const Route = createFileRoute('/t/$code')({
  loader: async ({ params }) => (CODE.test(params.code) ? getTripByCodeFn({ data: { code: params.code, view: true } }) : null),
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: 'Trip tidak ditemukan · JastipConnect' }, { name: 'robots', content: 'noindex' }] };
    const { trip, siteUrl } = loaderData;
    const title = `${trip.title} · JastipConnect`;
    const parts = [
      `${trip.origin.city} → ${trip.destination.city}`,
      `berangkat ${formatDate(trip.departureDate)}`,
      trip.kind === 'bagasi' ? `${formatMoney(trip.pricePerKg, trip.currency)}/kg` : `${trip.items.length} barang`,
      trip.kg ? `sisa ${formatKg(trip.kg.left)}` : null,
    ].filter(Boolean);
    const description = `${KIND_LABEL[trip.kind]}: ${parts.join(' · ')}`;
    const image = `${siteUrl}${coverFor(trip)}`;
    const url = `${siteUrl}/t/${trip.code}`;
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: trip.title },
        { property: 'og:description', content: description },
        { property: 'og:image', content: image },
        { property: 'og:url', content: url },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: trip.title },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image', content: image },
        ...(trip.status === 'draft' ? [{ name: 'robots', content: 'noindex' }] : []),
      ],
      links: [{ rel: 'canonical', href: url }],
    };
  },
  component: TripPage,
});

function TripPage() {
  const data = Route.useLoaderData();
  if (!data)
    return (
      <div className="container max-w-lg py-16">
        <EmptyState
          icon={<Package />}
          title="Trip tidak ditemukan"
          description="Link salah, atau trip sudah dihapus."
          action={
            <Button asChild>
              <Link to="/explore">Cari trip lain</Link>
            </Button>
          }
        />
      </div>
    );
  return <TripView trip={data.trip} provider={data.provider} mine={data.mine} />;
}

type Data = NonNullable<ReturnType<typeof Route.useLoaderData>>;

function TripView({ trip, provider, mine }: { trip: PublicTrip; provider: Data['provider']; mine: boolean }) {
  const catalog = useCatalog();
  const { user } = useMe();
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<BagasiDraft>(() => emptyDraft(trip.id));

  // Back from the magic link (backlog 1.5): reopen the request with what was entered. Only Bagasi trips take the
  // draft here; a Barang draft belongs to the items section.
  React.useEffect(() => {
    if (trip.kind !== 'bagasi' || !user) return;
    const d = takeRequestDraft<BagasiDraft>();
    if (d && d.kind === 'bagasi' && d.tripId === trip.id) {
      setDraft({ ...emptyDraft(trip.id), ...d });
      setOpen(true);
    }
  }, [trip.id, trip.kind, user]);

  const canRequest = trip.status === 'open' && !mine && (trip.kg?.left ?? 0) > 0;
  const blocked = trip.status !== 'open' ? `Trip ini ${TRIP_STATUS_LABEL[trip.status].toLowerCase()}.` : (trip.kg?.left ?? 0) <= 0 ? 'Bagasi sudah penuh.' : null;
  const cats = catalog.data?.categories ?? [];

  const howCard = catalog.data && (
    <Card className="p-4 max-lg:order-6">
      <h2 className="mb-3 text-sm font-bold text-navy">Cara kerja</h2>
      <HowItWorks text={catalog.data.texts.how_it_works} className="gap-2.5 text-sm" />
    </Card>
  );

  return (
    <div className="container py-4 sm:py-6">
      {trip.status === 'draft' && (
        <p className="mb-4 rounded-2xl bg-slate-100 p-4 text-sm text-navy">Draf: hanya Anda yang bisa melihat halaman ini. Terbitkan dari Trip saya.</p>
      )}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_380px] lg:gap-8">
        <div className="min-w-0 max-lg:contents lg:space-y-6">
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100 max-lg:order-[0] max-lg:-mx-4 max-lg:rounded-none sm:aspect-[21/9] sm:rounded-3xl">
            <img src={coverFor(trip)} alt="" className="h-full w-full object-cover" />
          </div>
          <header className="space-y-2 max-lg:order-1">
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              {KIND_LABEL[trip.kind]}
              {trip.status !== 'open' && <Badge tone="muted">{TRIP_STATUS_LABEL[trip.status]}</Badge>}
              <TripBadges featured={!!trip.featuredUntil} ticketVerified={trip.ticketVerified} />
            </p>
            <h1 className="text-2xl font-bold leading-[1.15] text-navy sm:text-4xl">{trip.title}</h1>
            <RouteLine from={`${trip.origin.city}, ${countryName(trip.origin.country)}`} to={`${trip.destination.city}, ${countryName(trip.destination.country)}`} className="text-[13px]" />
          </header>

          <FactRows
            className="max-lg:order-2"
            rows={[
              { icon: <PlaneTakeoff />, label: 'Berangkat', value: formatDate(trip.departureDate), sub: formatCountdown(trip.departureDate) },
              { icon: <PlaneLanding />, label: 'Tiba', value: formatDate(trip.arrivalDate) },
              { icon: <Clock />, label: trip.kind === 'bagasi' ? 'Batas drop-off' : 'Batas pesan', value: formatDate(trip.deadline), sub: formatCountdown(trip.deadline), highlight: trip.status === 'open' },
            ]}
          />

          {trip.kg && trip.totalKg != null && (
            <section aria-label="Sisa bagasi" className="max-lg:order-3">
              <LuggageMeter total={trip.totalKg} accepted={trip.kg.accepted} held={trip.kg.held} />
            </section>
          )}

          {trip.kind === 'barang' && (
            <div className="max-lg:order-3">
              <TripItems trip={trip} />
            </div>
          )}

          {trip.kind === 'bagasi' && cats.length > 0 && (
            <section aria-labelledby="cats-title" className="space-y-4 rounded-3xl bg-white p-4 shadow-card max-lg:order-4">
              <h2 id="cats-title" className="sr-only">
                Isi yang diterima
              </h2>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-navy">Diterima</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {cats
                    .filter((c) => trip.acceptedCategories.includes(c.key))
                    .map((c) => (
                      <li key={c.key}>
                        <Badge tone="teal">{c.label}</Badge>
                      </li>
                    ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-navy">Tidak diterima</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {cats
                    .filter((c) => !trip.acceptedCategories.includes(c.key))
                    .map((c) => (
                      <li key={c.key}>
                        <Badge tone="muted">
                          <Ban aria-hidden /> {c.label}
                        </Badge>
                      </li>
                    ))}
                </ul>
              </div>
            </section>
          )}

          <section aria-labelledby="detail-title" className="space-y-4 max-lg:order-7">
            <h2 id="detail-title" className="sr-only">
              Detail
            </h2>
            {trip.notes && (
              <InfoBlock title="Catatan penyedia" icon={<StickyNote />}>
                <p className="whitespace-pre-line">{trip.notes}</p>
              </InfoBlock>
            )}
            <InfoBlock title="Pembayaran" icon={<Wallet />}>
              {trip.paymentDue === 'after_shipping' ? 'Dibayar setelah dikirim.' : trip.kind === 'bagasi' ? 'Dibayar setelah ditimbang saat serah terima.' : 'Dibayar setelah barang dibeli.'}{' '}
              {catalog.data?.texts.no_money_handled}
            </InfoBlock>
            <InfoBlock title="Barang terlarang" icon={<Ban />} tone="red">
              {catalog.data ? <PlainText text={catalog.data.texts.prohibited_items} /> : <Skeleton className="h-10" />}
            </InfoBlock>
          </section>

          {catalog.data && <SafetyReminder text={catalog.data.texts.safety_reminder} className="max-lg:order-8" />}

          <div className="flex flex-wrap items-center gap-2 max-lg:order-9">
            <ShareTripButton trip={trip} variant={mine ? 'accent' : 'outline'} />
            {!mine && <ReportButton targetType="trip" targetId={trip.id} />}
            <ViewCount n={trip.viewCount} className="ml-auto" />
          </div>
        </div>

        <aside className="space-y-4 max-lg:contents lg:sticky lg:top-24 lg:self-start">
          <Card
            className={cn(
              'p-4 sm:p-5',
              !mine && trip.kind === 'bagasi' && 'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-lg:z-30 max-lg:rounded-none max-lg:border-t max-lg:border-border max-lg:py-3',
              !mine && trip.kind === 'barang' && 'max-lg:hidden',
            )}
          >
            {mine ? (
              <OwnerActions trip={trip} />
            ) : trip.kind === 'bagasi' ? (
              <BuyerCta price={<><span className="num text-3xl font-bold">{formatMoney(trip.pricePerKg, trip.currency)}</span><span className="text-sm text-slate-500">/kg</span></>} canRequest={canRequest} catalogReady={!!catalog.data} blocked={blocked} onRequest={() => setOpen(true)} />
            ) : (
              <p className="font-semibold text-navy">{trip.items.length} barang di trip ini</p>
            )}
          </Card>
          <ProviderSummary provider={provider} className="max-lg:order-5" />
          {howCard}
        </aside>
      </div>

      {catalog.data && trip.kind === 'bagasi' && !mine && (
        <BagasiRequestDialog trip={trip} catalog={catalog.data} initial={draft} open={open} onOpenChange={setOpen} />
      )}
    </div>
  );
}

function BuyerCta({ price, catalogReady, canRequest, blocked, onRequest }: { price: React.ReactNode; catalogReady: boolean; canRequest: boolean; blocked: string | null; onRequest: () => void }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <p className="text-navy">
          <span className="block text-xs text-slate-500 lg:hidden">Harga</span>
          {price}
        </p>
        <Button size="lg" variant="accent" className="flex-1 lg:w-full lg:flex-none" disabled={!canRequest || !catalogReady} onClick={onRequest}>
          Request titip
        </Button>
      </div>
      {blocked && <p className="mt-2 text-center text-sm text-slate-600">{blocked}</p>}
    </div>
  );
}

function OwnerActions({ trip }: { trip: PublicTrip }) {
  return (
    <div className="mt-4 grid gap-2">
      <p className="text-sm text-slate-600">Ini trip Anda.</p>
      <Button asChild>
        <Link to="/trips/$id/sheet" params={{ id: trip.id }}>
          <FileSpreadsheet /> Lembar order
        </Link>
      </Button>
      <Button asChild variant="outline">
        <Link to="/trips/$id/edit" params={{ id: trip.id }}>
          <Pencil /> Ubah trip
        </Link>
      </Button>
    </div>
  );
}

function InfoBlock({ title, icon, tone, children }: { title: string; icon: React.ReactNode; tone?: 'red'; children: React.ReactNode }) {
  return (
    <div className={cn('rounded-3xl p-4', tone === 'red' ? 'bg-red-50' : 'bg-white shadow-card')}>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-navy">
        <span className={cn('flex h-7 w-7 items-center justify-center rounded-full [&_svg]:h-4 [&_svg]:w-4', tone === 'red' ? 'bg-red-100 text-red-600' : 'bg-teal-50 text-teal-700')}>{icon}</span>
        {title}
      </h3>
      <div className="text-sm leading-relaxed text-slate-600">{children}</div>
    </div>
  );
}

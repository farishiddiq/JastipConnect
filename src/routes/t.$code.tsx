import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Ban, Check, Clock, FileSpreadsheet, Navigation, Package, Pencil, StickyNote } from 'lucide-react';
import { getTripByCodeFn } from '@/backend/trips/functions';
import type { PublicTrip } from '@/backend/views';
import { TripItems } from '@/components/barang/TripItems';
import { BagasiRequestDialog, emptyDraft, type BagasiDraft } from '@/components/listing/BagasiRequestForm';
import { EmptyState, Fact, FactRows, HowItWorks, PlainText, ProviderSummary, SafetyReminder, TripBadges, ViewCount } from '@/components/listing/display';
import { coverFor, countryName, formatCountdown, formatDate, formatKg, formatMoney, KIND_LABEL, TRIP_STATUS_LABEL } from '@/components/listing/format';
import { LuggageMeter } from '@/components/listing/LuggageMeter';
import { RouteLine } from '@/components/listing/TripCard';
import { ShareTripButton } from '@/components/listing/ShareTrip';
import { useCatalog, type Catalog } from '@/components/listing/useCatalog';
import { SaveButton } from '@/components/profile/SaveButton';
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
  const due = trip.paymentDue === 'after_shipping' ? 'Dibayar setelah dikirim.' : trip.kind === 'bagasi' ? 'Dibayar setelah ditimbang saat serah terima.' : 'Dibayar setelah barang dibeli.';
  const payment = [due, catalog.data?.texts.no_money_handled].filter(Boolean).join(' ');
  const cats = catalog.data?.categories ?? [];

  const howCard = catalog.data && !mine && (
    <Card className="p-4 max-md:order-6 md:hidden">
      <h2 className="mb-3 text-sm font-bold text-navy">Cara kerja</h2>
      <HowItWorks text={catalog.data.texts.how_it_works} className="gap-2.5 text-sm" />
    </Card>
  );
  const price = (
    <>
      <span className="num text-3xl font-bold">{formatMoney(trip.pricePerKg, trip.currency)}</span>
      <span className="text-sm text-slate-500">/kg</span>
    </>
  );

  return (
    <div className="container py-4 max-md:pt-0 sm:py-6">
      {trip.status === 'draft' && (
        <p className="mb-4 rounded-2xl bg-slate-100 p-4 max-md:mt-4 text-sm text-navy">Draf: hanya Anda yang bisa melihat halaman ini. Terbitkan dari Trip saya.</p>
      )}
      <div className="grid gap-6 max-md:flex max-md:flex-col max-md:gap-5 lg:grid-cols-[1fr_380px] lg:gap-8">
        <div className="min-w-0 space-y-6 max-md:contents max-md:space-y-0">
          <div className="relative aspect-[2/1] overflow-hidden rounded-2xl bg-slate-100 max-md:order-[0] max-md:-mx-4 max-md:aspect-[4/3] max-md:rounded-none sm:aspect-[21/9] sm:rounded-3xl">
            <img src={coverFor(trip)} alt="" className="h-full w-full object-cover" />
            {trip.status !== 'draft' && <SaveButton tripId={trip.id} className="absolute right-3 top-3 h-11 w-11 sm:right-4 sm:top-4" />}
          </div>
          <header className="space-y-2 max-md:order-1">
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              {KIND_LABEL[trip.kind]}
              {trip.status !== 'open' && <Badge tone="muted">{TRIP_STATUS_LABEL[trip.status]}</Badge>}
              <TripBadges featured={!!trip.featuredUntil} ticketVerified={trip.ticketVerified} />
            </p>
            <h1 className="text-[1.75rem] font-bold leading-9 text-navy sm:text-4xl sm:leading-10">{trip.title}</h1>
            <p className="text-slate-600 max-md:hidden">
              {trip.origin.city}, {countryName(trip.origin.country)} → {trip.destination.city}, {countryName(trip.destination.country)}
            </p>
            <RouteLine from={`${trip.origin.city}, ${countryName(trip.origin.country)}`} to={`${trip.destination.city}, ${countryName(trip.destination.country)}`} className="md:hidden" />
          </header>

          <FactRows
            className="max-md:order-2 md:hidden"
            rows={[
              { icon: <Navigation className="fill-current" />, label: 'Berangkat', value: formatDate(trip.departureDate), sub: formatCountdown(trip.departureDate) },
              { icon: <Navigation className="-rotate-90 fill-current" />, label: 'Tiba', value: formatDate(trip.arrivalDate) },
              { icon: <Clock />, label: trip.kind === 'bagasi' ? 'Batas drop-off' : 'Batas pesan', value: formatDate(trip.deadline), sub: formatCountdown(trip.deadline), highlight: trip.status === 'open' },
            ]}
          />

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-border py-4 max-md:hidden sm:grid-cols-3">
            <Fact label="Berangkat" value={formatDate(trip.departureDate)} sub={formatCountdown(trip.departureDate)} />
            <Fact label="Tiba" value={formatDate(trip.arrivalDate)} />
            <Fact label={trip.kind === 'bagasi' ? 'Batas drop-off' : 'Batas pesan'} value={formatDate(trip.deadline)} sub={formatCountdown(trip.deadline)} highlight={trip.status === 'open'} />
          </dl>

          {trip.kg && trip.totalKg != null && (
            <section aria-label="Sisa bagasi" className="max-md:order-3">
              <LuggageMeter total={trip.totalKg} accepted={trip.kg.accepted} held={trip.kg.held} plain={mine} />
            </section>
          )}

          {trip.kind === 'barang' && (
            <div className="max-md:order-7">
              <TripItems trip={trip} />
            </div>
          )}

          {trip.kind === 'bagasi' && cats.length > 0 && (
            <section aria-labelledby="cats-title" className="grid gap-4 max-md:order-4 max-md:rounded-3xl max-md:bg-white max-md:p-4 max-md:shadow-card sm:grid-cols-2">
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
                        <Badge tone="teal">
                          {c.label}
                        </Badge>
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

          <section aria-labelledby="detail-title" className={cn('divide-y divide-border border-y border-border max-md:order-7', mine && 'max-md:space-y-3 max-md:divide-y-0 max-md:border-y-0')}>
            <h2 id="detail-title" className="sr-only">
              Detail
            </h2>
            {trip.notes && (
              <InfoBlock title="Catatan penyedia" icon={<StickyNote />} card={mine}>
                <p className="whitespace-pre-line">{trip.notes}</p>
              </InfoBlock>
            )}
            <InfoBlock title="Pembayaran" icon={<Check />} card={mine} bullets={mine ? payment.split(/(?<=\.)\s+/) : undefined}>
              {payment}
            </InfoBlock>
            <InfoBlock title="Barang terlarang" icon={<Ban />} tone="red" card={mine} bullets={mine ? catalog.data?.texts.prohibited_items.split('\n') : undefined}>
              {catalog.data ? <PlainText text={catalog.data.texts.prohibited_items} /> : <Skeleton className="h-10" />}
            </InfoBlock>
          </section>

          {catalog.data && <SafetyReminder text={catalog.data.texts.safety_reminder} className="max-md:order-8" />}

          <div className="flex flex-wrap items-center gap-2 max-md:order-9">
            <ShareTripButton trip={trip} variant={mine ? 'accent' : 'outline'} />
            {!mine && <ReportButton targetType="trip" targetId={trip.id} />}
            <ViewCount n={trip.viewCount} className="ml-auto" />
          </div>
        </div>

        <aside className="space-y-4 max-md:contents max-md:space-y-0 lg:sticky lg:top-24 lg:self-start">
          <Card
            className={cn(
              'p-4 sm:p-5',
              mine && 'max-md:order-6',
              !mine && trip.kind === 'bagasi' && 'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:rounded-none max-md:border-t max-md:border-border max-md:pb-[calc(1rem+env(safe-area-inset-bottom))]',
              !mine && trip.kind === 'barang' && 'max-md:hidden',
            )}
          >
            {trip.kind === 'bagasi' ? (
              <p className={cn('text-navy', !mine && 'max-md:hidden')}>{price}</p>
            ) : (
              <p className="font-semibold text-navy max-md:hidden">{trip.items.length} barang di trip ini</p>
            )}
            {mine ? (
              <OwnerActions trip={trip} />
            ) : trip.kind === 'bagasi' ? (
              <BuyerCta price={price} catalog={catalog.data} canRequest={canRequest} blocked={blocked} onRequest={() => setOpen(true)} />
            ) : (
              catalog.data && <HowItWorks text={catalog.data.texts.how_it_works} className="mt-4 max-md:hidden" />
            )}
          </Card>
          <ProviderSummary provider={provider} className="max-md:order-5" />
          {howCard}
        </aside>
      </div>

      {catalog.data && trip.kind === 'bagasi' && !mine && (
        <BagasiRequestDialog trip={trip} catalog={catalog.data} initial={draft} open={open} onOpenChange={setOpen} />
      )}
    </div>
  );
}

function BuyerCta({ price, catalog, canRequest, blocked, onRequest }: { price: React.ReactNode; catalog: Catalog | undefined; canRequest: boolean; blocked: string | null; onRequest: () => void }) {
  return (
    <>
      <div className="mt-4 space-y-4 max-md:hidden">
        {catalog && <HowItWorks text={catalog.texts.how_it_works} />}
        <Button size="lg" className="w-full" disabled={!canRequest || !catalog} onClick={onRequest}>
          Request titip
        </Button>
        {blocked && <p className="text-center text-sm text-slate-600">{blocked}</p>}
      </div>
      <div className="md:hidden">
        <div className="flex items-center justify-between gap-4">
          <p className="text-navy">
            <span className="block text-xs text-slate-500">Harga</span>
            {price}
          </p>
          <Button size="lg" variant="accent" className="flex-1" disabled={!canRequest || !catalog} onClick={onRequest}>
            Request titip
          </Button>
        </div>
        {blocked && <p className="mt-2 text-center text-sm text-slate-600">{blocked}</p>}
      </div>
    </>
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

/** A titled text. `card` (the owner's view on phones) puts it in its own card with an icon, `bullets` as a list with dots. */
function InfoBlock({ title, icon, tone, card, bullets, children }: { title: string; icon: React.ReactNode; tone?: 'red'; card?: boolean; bullets?: string[]; children: React.ReactNode }) {
  const red = tone === 'red';
  return (
    <div className={cn('grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6 max-md:block', card && 'max-md:rounded-3xl max-md:p-4', card && (red ? 'max-md:bg-red-50' : 'max-md:bg-white max-md:shadow-card'))}>
      <h3 className={cn('text-sm font-semibold text-navy', card ? 'max-md:mb-3 max-md:flex max-md:items-center max-md:gap-2' : 'max-md:mb-1')}>
        {card && <span className={cn('hidden h-7 w-7 items-center justify-center rounded-full max-md:flex [&_svg]:h-4 [&_svg]:w-4', red ? 'bg-red-100 text-red-600' : 'bg-teal-100 text-teal-700')}>{icon}</span>}
        {title}
      </h3>
      <div className={cn('text-sm leading-relaxed text-slate-600', bullets && 'max-md:hidden')}>{children}</div>
      {bullets && (
        <ul className="grid gap-1.5 text-sm leading-relaxed text-slate-600 md:hidden">
          {bullets
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l, i) =>
              red && !l.startsWith('- ') ? (
                <li key={i}>{l}</li>
              ) : (
                <li key={i} className="flex gap-2.5">
                  <span className={cn('mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full', red ? 'bg-red-500' : 'bg-teal-500')} aria-hidden />
                  <span>{l.replace(/^- /, '')}</span>
                </li>
              ),
            )}
        </ul>
      )}
    </div>
  );
}

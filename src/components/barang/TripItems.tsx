import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { PlayCircle, ShieldAlert } from 'lucide-react';
import type { PublicTrip } from '@/backend/views';
import { goodsPhoto } from '@/components/listing/format';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import { takeRequestDraft } from '@/lib/draft';
import { cn } from '@/lib/utils';
import { BarangRequestForm, parseBarangDraft, type BarangDraft } from './BarangRequestForm';
import { categoryInfo, COUNTRY_LABEL, formatMoney, useCatalog, type Country } from './common';

type Item = PublicTrip['items'][number];

/**
 * The items of a Barang trip, all on its one page (backlog 4.4; flow step 1 "Scrolls the items": photos, prices
 * and what is left, no sign-up). Each item opens the request form. Rendered by the trip page at /t/$code.
 */
export function TripItems({ trip }: { trip: PublicTrip }) {
  const { user } = useMe();
  const catalog = useCatalog();
  const [open, setOpen] = React.useState(false);
  const [itemId, setItemId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<BarangDraft | null>(null);

  // Back from the sign-in link with a request draft for this trip: reopen the form filled in (backlog 1.5).
  React.useEffect(() => {
    if (!user) return;
    const d = parseBarangDraft(takeRequestDraft<unknown>(), trip.id);
    if (d) {
      setDraft(d);
      setItemId(d.itemId);
      setOpen(true);
    }
  }, [user, trip.id]);

  const mine = !!user && user.id === trip.ownerId;
  const accepting = trip.status === 'open' && trip.deadline >= new Date().toISOString().slice(0, 10);

  function request(it: Item) {
    setDraft(null);
    setItemId(it.id);
    setOpen(true);
  }

  if (!trip.items.length) return <p className="text-sm text-slate-500">Belum ada barang di trip ini.</p>;

  return (
    <section aria-label="Barang" className="space-y-3">
      <h2 className="text-base font-bold text-navy md:text-xl">{trip.items.length} barang di trip ini</h2>
      <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {trip.items.map((it) => {
          const cat = categoryInfo(catalog.data?.categories, it.category, it.subcategory);
          const soldOut = it.left === 0;
          return (
            <li key={it.id}>
              <Card className={cn('flex h-full gap-3 p-3 md:flex-col', soldOut && 'opacity-70')}>
                <ItemMedia item={it} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-navy">{it.title}</h3>
                  <p className="text-xs text-slate-500">
                    {cat.label} · dibeli di {COUNTRY_LABEL[it.boughtIn as Country] ?? it.boughtIn}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-1.5">
                    {it.left != null && <Badge tone={soldOut ? 'red' : it.left <= 2 ? 'amber' : 'teal'}>{soldOut ? 'Habis' : `Tersisa ${it.left}`}</Badge>}
                    {cat.customsWarning && (
                      <Link to="/safety" title="Cek aturan bea cukai dan karantina" className="inline-flex min-h-9 items-center rounded-lg text-xs font-semibold text-warn-700 underline-offset-2 hover:underline">
                        <ShieldAlert className="mr-1 h-3.5 w-3.5" aria-hidden /> Cek bea cukai
                      </Link>
                    )}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-1 md:flex-col md:items-stretch">
                    <p className="num text-base font-extrabold text-navy">{formatMoney(it.price, trip.currency)}</p>
                    {!mine && accepting && !soldOut && (
                      <Button size="sm" onClick={() => request(it)}>
                        Request
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
      {!mine && <BarangRequestForm trip={trip} open={open} onOpenChange={setOpen} itemId={itemId} draft={draft} />}
    </section>
  );
}

function ItemMedia({ item }: { item: Item }) {
  const [playing, setPlaying] = React.useState(false);
  if (playing && item.videoUrl)
    return <video src={item.videoUrl} controls autoPlay playsInline className="aspect-square w-24 shrink-0 self-start rounded-2xl bg-black object-contain md:aspect-[4/3] md:w-full" />;
  return (
    <div className="relative aspect-square w-24 shrink-0 self-start overflow-hidden rounded-2xl bg-slate-100 md:aspect-[4/3] md:w-full">
      {item.imageUrl ? (
        <img src={item.imageUrl} alt={item.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <>
          <img src={goodsPhoto(item)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          {/* Not the provider's own photo, so it says so. */}
          <span className="absolute left-1.5 top-1.5 rounded-full bg-deep/80 px-2 py-0.5 text-[11px] font-semibold text-snow">Ilustrasi</span>
        </>
      )}
      {item.videoUrl && (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-deep/80 px-2.5 py-1 text-xs font-semibold text-white max-md:bottom-1.5 max-md:right-1.5 max-md:px-2 max-md:py-0.5 max-md:text-[11px]"
        >
          <PlayCircle className="h-4 w-4" /> Video
        </button>
      )}
    </div>
  );
}

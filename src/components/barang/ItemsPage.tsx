import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Check, Clock, Copy, ExternalLink, Layers, Pencil, Plus, Share2, ShoppingBag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { addItemsFn, myTripsFn, removeItemFn, shareClickedFn, updateItemFn } from '@/backend/trips/functions';
import type { PublicTrip } from '@/backend/views';
import { useSignIn } from '@/components/auth/SignIn';
import { EmptyState } from '@/components/listing/display';
import { formatCountdown, formatDate } from '@/components/listing/format';
import { RouteLine } from '@/components/listing/TripCard';
import { PublishProblemNote, usePublish } from '@/components/trips/publish';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge, Card, Skeleton, Tabs } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import type { Category } from '@/lib/domain/categories';
import { VIDEO_MAX_LABEL } from '@/lib/domain/uploads';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { categoryInfo, COUNTRY_LABEL, formatMoney, Notice, useCatalog, type Country } from './common';
import { draftErrors, draftToInput, emptyDraft, ItemFields, useScrollToError, type DraftErrors, type ItemDraft } from './ItemFields';
import { PhotoField } from './PhotoField';

type Item = PublicTrip['items'][number];
export const MY_TRIPS_KEY = ['trips', 'mine'] as const;

/**
 * Posting Barang items (backlog 2.2, 4.4; flow: Way A "Plans ahead" and Way B "Spots it in store"). Both ways
 * feed the one trip page at /t/<code>, whose link goes to the WhatsApp group.
 */
export function ItemsPage({ tripId }: { tripId: string }) {
  const { user, loading } = useMe();
  const signIn = useSignIn();
  const trips = useQuery({ queryKey: MY_TRIPS_KEY, queryFn: () => myTripsFn(), enabled: !!user });
  const catalog = useCatalog();
  const trip = trips.data?.find((t) => t.id === tripId);
  const today = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = React.useState<'quick' | 'bulk' | null>(null);
  const { publish, busy, problem } = usePublish();

  if (loading || (user && (trips.isLoading || catalog.isLoading)))
    return (
      <div className="container max-w-2xl space-y-3 py-8">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64" />
      </div>
    );
  if (!user)
    return (
      <div className="container max-w-lg py-16">
        <EmptyState page icon={<ShoppingBag />} title="Masuk dulu" description="Masuk untuk menambah barang ke trip Anda." action={<Button onClick={() => signIn()}>Masuk</Button>} />
      </div>
    );
  if (!trip || trip.kind !== 'barang' || !catalog.data)
    return (
      <div className="container max-w-lg py-16">
        <EmptyState
          page
          icon={<ShoppingBag />}
          title={catalog.error ? errorMessage(catalog.error) : 'Trip tidak ditemukan'}
          action={
            <Button asChild>
              <Link to="/trips">Ke Trip saya</Link>
            </Button>
          }
        />
      </div>
    );

  // On the trip (departed) the quick camera post comes first; before it, the bulk editor.
  const current = mode ?? (trip.departureDate <= today ? 'quick' : 'bulk');
  const country = trip.origin.country as Country;
  const closed = trip.status === 'completed' || !!trip.removedAt;

  return (
    <div className="container max-w-2xl py-6 pb-24 lg:max-w-6xl">
      <header className="mb-5 space-y-1">
        <p className="text-sm font-semibold text-teal-700">Jastip Barang</p>
        <h1 className="text-[28px] font-extrabold leading-9 tracking-tight text-navy sm:text-3xl sm:leading-10">{trip.title}</h1>
        <RouteLine from={trip.origin.city} to={trip.destination.city} className="pt-1 md:max-w-md" />
      </header>
      <div className={cn('flex flex-col gap-5', !closed && 'lg:grid lg:grid-cols-[1fr_400px] lg:items-start lg:gap-8')}>
      <div className="flex min-w-0 flex-col gap-5 max-lg:contents lg:order-2">
      <div className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-card">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700">
          <Clock className="h-3.5 w-3.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-600">Batas pesan</p>
          <p className="text-xs font-semibold text-teal-700">{formatCountdown(trip.deadline)}</p>
        </div>
        <p className="num text-[15px] font-bold text-navy">{formatDate(trip.deadline)}</p>
      </div>

      {trip.status === 'draft' && !trip.removedAt && (
        <Notice tone="amber" className="flex flex-wrap items-center justify-between gap-3 max-lg:order-3">
          <span className="min-w-0 flex-1 basis-48">Trip masih draf. Klien baru melihat barang setelah trip terbit.</span>
          {trip.items.length > 0 && (
            <Button size="sm" disabled={busy} onClick={() => publish(trip.id)}>
              {busy ? 'Menerbitkan…' : 'Terbitkan'}
            </Button>
          )}
          <div className="w-full empty:hidden">
            <PublishProblemNote problem={problem} />
          </div>
        </Notice>
      )}
      {/* Sharing makes sense once there is something to order. */}
      {trip.status === 'open' && trip.items.length > 0 && (
        <div className="max-lg:order-3">
          <SharePanel trip={trip} />
        </div>
      )}

      <div className="max-lg:order-2">
        <PostedItems trip={trip} categories={catalog.data.categories} readOnly={closed} />
      </div>
      </div>

      <div className="min-w-0 max-lg:order-1 empty:hidden">
      {!closed && (
        <section className="space-y-4">
          <Tabs
            label="Cara menambah barang"
            value={current}
            onChange={setMode}
            items={[
              { value: 'quick', label: <><Camera className="h-4 w-4 max-md:hidden" /> Di toko</> },
              { value: 'bulk', label: <><Layers className="h-4 w-4 max-md:hidden" /> Banyak sekaligus</> },
            ]}
          />
          {current === 'quick' ? (
            <QuickPost trip={trip} categories={catalog.data.categories} country={country} />
          ) : (
            <BulkItems trip={trip} categories={catalog.data.categories} country={country} />
          )}
        </section>
      )}
      </div>
      </div>
    </div>
  );
}

function useRefresh() {
  const qc = useQueryClient();
  // Items show on the trip page, the order sheet and the dashboard: refresh them all.
  return () => qc.invalidateQueries();
}

/** "Bagikan ke grup WhatsApp": the one live page, /t/<code>. */
function SharePanel({ trip }: { trip: PublicTrip }) {
  const [copied, setCopied] = React.useState(false);
  const url = typeof window === 'undefined' ? `/t/${trip.code}` : `${window.location.origin}/t/${trip.code}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(`${trip.title}\nLihat barang dan pesan di sini: ${url}`)}`;
  const tapped = () => void shareClickedFn({ data: { tripId: trip.id } }).catch(() => {});
  return (
    <Card className="grid grid-cols-2 items-center gap-2 p-4">
      <p className="col-span-2 text-sm text-slate-600">
        <span className="max-md:hidden">Semua barang ada di satu halaman. Bagikan link-nya ke grup WhatsApp; barang baru langsung muncul di sana.</span>
        <span className="md:hidden">Satu halaman untuk semua barang.</span>
      </p>
      <Button asChild variant="accent" className="col-span-2">
        <a href={wa} target="_blank" rel="noopener noreferrer" onClick={tapped}>
          <Share2 /> Bagikan ke grup WhatsApp
        </a>
      </Button>
      <Button
        variant="outline"
        onClick={async () => {
          tapped();
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            toast.error('Tidak bisa menyalin. Salin link dari halaman trip.');
          }
        }}
      >
        {copied ? <Check /> : <Copy />} {copied ? 'Tersalin' : 'Salin link'}
      </Button>
      <Button asChild variant="ghost" className="border border-border">
        <a href={`/t/${trip.code}`}>
          <ExternalLink /> Lihat halaman
        </a>
      </Button>
    </Card>
  );
}

/**
 * Way B, "Spots it in store": camera first, then price, name, category, Post. The form stays open for the next
 * item and keeps the category and country, so a run of finds takes a few taps each.
 */
function QuickPost({ trip, categories, country }: { trip: PublicTrip; categories: Category[]; country: Country }) {
  const refresh = useRefresh();
  const [d, setD] = React.useState<ItemDraft>(() => emptyDraft(country));
  const [errors, setErrors] = React.useState<DraftErrors>({});
  const [busy, setBusy] = React.useState(false);
  const set = (patch: Partial<ItemDraft>) => setD((x) => ({ ...x, ...patch }));
  const formRef = React.useRef<HTMLFormElement>(null);
  const scrollToError = useScrollToError();

  async function post(e: React.FormEvent) {
    e.preventDefault();
    const errs = draftErrors(d, { needImage: true });
    setErrors(errs);
    if (Object.keys(errs).length) return requestAnimationFrame(() => scrollToError(formRef.current));
    setBusy(true);
    try {
      unwrap(await addItemsFn({ data: { tripId: trip.id, items: [{ ...draftToInput(d), image: d.image! }] } }));
      toast.success(`"${d.title.trim()}" sudah tampil di halaman trip.`);
      setD(emptyDraft(d.boughtIn, d));
      setErrors({});
      await refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <form ref={formRef} onSubmit={post} className="space-y-4" noValidate>
        <PhotoField value={d.image} onChange={(image) => set({ image })} label="Foto barang" size="lg" error={errors.image} />
        {d.image && (
          <>
            <ItemFields draft={d} set={set} categories={categories} currency={trip.currency} errors={errors} idPrefix="quick" autoFocusPrice />
            <Button type="submit" variant="accent" size="lg" className="h-14 w-full text-base" disabled={busy}>
              <Plus /> {busy ? 'Memasang…' : 'Pasang sekarang'}
            </Button>
          </>
        )}
      </form>
    </Card>
  );
}

/** Way A, "Plans ahead": several items written in one sitting and saved in one go (backlog 4.4). */
function BulkItems({ trip, categories, country }: { trip: PublicTrip; categories: Category[]; country: Country }) {
  const refresh = useRefresh();
  const [rows, setRows] = React.useState<ItemDraft[]>(() => [emptyDraft(country)]);
  const [errors, setErrors] = React.useState<Record<string, DraftErrors>>({});
  const [busy, setBusy] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  const scrollToError = useScrollToError();
  const update = (key: string, patch: Partial<ItemDraft>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const MAX = 20;

  async function saveAll() {
    const errs: Record<string, DraftErrors> = {};
    for (const r of rows) {
      const e = draftErrors(r, { needImage: true });
      if (Object.keys(e).length) errs[r.key] = e;
    }
    setErrors(errs);
    if (Object.keys(errs).length) return requestAnimationFrame(() => scrollToError(listRef.current));
    setBusy(true);
    try {
      const items = rows.map((r) => ({ ...draftToInput(r), image: r.image!, video: r.video }));
      unwrap(await addItemsFn({ data: { tripId: trip.id, items } }));
      toast.success(`${rows.length} barang sudah tampil di halaman trip.`);
      const last = rows[rows.length - 1];
      setRows([emptyDraft(last.boughtIn, last)]);
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" ref={listRef}>
      {rows.map((r, i) => (
        <Card key={r.key} className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <p className="font-bold text-navy">Barang {i + 1}</p>
            {rows.length > 1 && (
              <Button variant="ghost" size="icon-sm" aria-label={`Hapus baris barang ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                <Trash2 />
              </Button>
            )}
          </div>
          <PhotoField
            value={r.image}
            onChange={(image) => update(r.key, { image })}
            label="Foto"
            error={errors[r.key]?.image}
            hint={`Video opsional, MP4 atau WebM, maks. ${VIDEO_MAX_LABEL}.`}
            video={{ value: r.video, onChange: (video) => update(r.key, { video }) }}
          />
          <ItemFields draft={r} set={(p) => update(r.key, p)} categories={categories} currency={trip.currency} errors={errors[r.key] ?? {}} idPrefix={`bulk-${r.key}`} />
        </Card>
      ))}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="soft"
          className="sm:flex-1"
          disabled={rows.length >= MAX}
          onClick={() => {
            const last = rows[rows.length - 1];
            setRows((rs) => [...rs, emptyDraft(last?.boughtIn ?? country, last)]);
          }}
        >
          <Plus /> Tambah baris
        </Button>
        <Button variant="accent" className="sm:flex-1" onClick={saveAll} disabled={busy}>
          {busy ? 'Menyimpan…' : `Simpan ${rows.length} barang`}
        </Button>
      </div>
    </div>
  );
}

/** What is on the trip page now, with edit and remove. Items in "Lainnya" ask to be moved (backlog 2.2). */
function PostedItems({ trip, categories, readOnly }: { trip: PublicTrip; categories: Category[]; readOnly: boolean }) {
  const refresh = useRefresh();
  const [editing, setEditing] = React.useState<Item | null>(null);
  const [removing, setRemoving] = React.useState<Item | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      unwrap(await removeItemFn({ data: { itemId: removing.id } }));
      toast.success('Barang dihapus dari halaman trip.');
      setRemoving(null);
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-extrabold text-navy">Barang di halaman trip ({trip.items.length})</h2>
      {!trip.items.length && <p className="text-sm text-slate-500">Belum ada barang.</p>}
      <ul className="space-y-2">
        {trip.items.map((it) => {
          const cat = categoryInfo(categories, it.category, it.subcategory);
          return (
            <li key={it.id}>
              <Card className="flex items-center gap-3 p-3">
                {it.imageUrl ? (
                  <img src={it.imageUrl} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" loading="lazy" />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                    <Camera />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-navy">{it.title}</p>
                  <p className="text-sm font-bold text-navy">{formatMoney(it.price, trip.currency)}</p>
                  <p className="text-xs text-slate-500">
                    {cat.label}
                    <br />
                    {COUNTRY_LABEL[it.boughtIn as Country]}
                    {it.quantity != null && ` · ${it.left ? `tersisa ${it.left}` : 'habis'} (${it.sold} diterima)`}
                  </p>
                  {cat.other && !readOnly && (
                    <button type="button" className="mt-1" onClick={() => setEditing(it)}>
                      <Badge tone="amber">Lainnya — ubah kategori</Badge>
                    </button>
                  )}
                </div>
                {!readOnly && (
                  <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                    <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${it.title}`} onClick={() => setEditing(it)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" className="text-red-600 hover:bg-red-50" aria-label={`Hapus ${it.title}`} onClick={() => setRemoving(it)}>
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      {editing && <EditItemDialog trip={trip} item={editing} categories={categories} onClose={() => setEditing(null)} />}

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus barang?</DialogTitle>
            <DialogDescription>
              "{removing?.title}" hilang dari halaman trip. Request yang sudah masuk tetap ada di daftar order.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={remove} disabled={busy}>
              {busy ? 'Menghapus…' : 'Hapus'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function EditItemDialog({ trip, item, categories, onClose }: { trip: PublicTrip; item: Item; categories: Category[]; onClose: () => void }) {
  const refresh = useRefresh();
  const known = categoryInfo(categories, item.category, item.subcategory);
  const valid = !!categories.find((c) => c.key === item.category)?.subcategories.some((s) => s.key === item.subcategory);
  const [d, setD] = React.useState<ItemDraft>(() => ({
    key: item.id,
    image: item.imageUrl,
    video: item.videoUrl,
    title: item.title,
    price: String(item.price),
    quantity: item.quantity == null ? '' : String(item.quantity),
    // An item whose category pair left the list has to pick a new one.
    category: valid ? item.category : '',
    subcategory: valid ? item.subcategory : '',
    boughtIn: item.boughtIn as Country,
  }));
  const [errors, setErrors] = React.useState<DraftErrors>({});
  const [busy, setBusy] = React.useState(false);
  const set = (patch: Partial<ItemDraft>) => setD((x) => ({ ...x, ...patch }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const errs = draftErrors(d, { needImage: false });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      // Video: a new clip replaces, a removed one is cleared (null), an untouched one is left out.
      const video = d.video === item.videoUrl ? undefined : d.video?.startsWith('data:') ? d.video : null;
      unwrap(await updateItemFn({ data: { itemId: item.id, item: { ...draftToInput(d), ...(video === undefined ? {} : { video }) } } }));
      toast.success('Barang diperbarui.');
      await refresh();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>Ubah barang</DialogTitle>
            {known.other && <DialogDescription>Barang ini ada di "Lainnya". Pilih kategori yang tepat jika ada.</DialogDescription>}
          </DialogHeader>
          <DialogBody className="space-y-4">
            <PhotoField
              value={d.image}
              onChange={(image) => set({ image: image ?? item.imageUrl })}
              removable={false}
              label="Foto"
              error={errors.image}
              video={{ value: d.video, onChange: (video) => set({ video }) }}
            />
            <ItemFields draft={d} set={set} categories={categories} currency={trip.currency} errors={errors} idPrefix="edit" />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Menyimpan…' : 'Simpan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

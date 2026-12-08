import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { createRequestFn } from '@/backend/orders/functions';
import type { PublicTrip } from '@/backend/views';
import { useSignIn } from '@/components/auth/SignIn';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { errorMessage, unwrap } from '@/lib/errors';
import { categoryInfo, formatMoney, Notice, PlainText, Steps, useCatalog } from './common';

type Item = PublicTrip['items'][number];

/** What the form holds; it also travels with the magic link when the buyer signs up (backlog 1.5). */
export type BarangDraft = {
  kind: 'barang';
  tripId: string;
  itemId: string;
  quantity: number;
  note: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
};

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** A draft that came back from sign-in is untrusted JSON: keep only the fields, with the right types. */
export function parseBarangDraft(raw: unknown, tripId: string): BarangDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.kind !== 'barang' || r.tripId !== tripId || typeof r.itemId !== 'string') return null;
  const q = Number(r.quantity);
  return {
    kind: 'barang',
    tripId,
    itemId: r.itemId,
    quantity: Number.isInteger(q) && q > 0 ? q : 1,
    note: str(r.note, 1000),
    recipientName: str(r.recipientName, 80),
    recipientPhone: str(r.recipientPhone, 32),
    recipientAddress: str(r.recipientAddress, 500),
  };
}

/**
 * The Barang request (backlog 3.2, 4.4; flow step 2): item, quantity (never above what is left), notes and the
 * recipient. Signed out, the buyer signs up from here and the form reopens filled in after the link.
 * It is a request, not a reservation: the provider buys after accepting.
 */
export function BarangRequestForm({
  trip,
  open,
  onOpenChange,
  itemId,
  draft,
}: {
  trip: PublicTrip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemId: string | null;
  draft?: BarangDraft | null;
}) {
  const { user } = useMe();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const catalog = useCatalog();
  const [f, setF] = React.useState<BarangDraft>(() => blank(trip.id, itemId));
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const set = (patch: Partial<BarangDraft>) => setF((x) => ({ ...x, ...patch }));

  // Each opening starts from the tapped item, or from the draft that came back with the sign-in link.
  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setF((prev) => {
      const base = draft ?? { ...blank(trip.id, itemId ?? prev.itemId), note: '', recipientName: prev.recipientName, recipientPhone: prev.recipientPhone, recipientAddress: prev.recipientAddress };
      return {
        ...base,
        recipientName: base.recipientName || user?.name || '',
        recipientPhone: base.recipientPhone || user?.phone || '',
      };
    });
  }, [open, itemId, draft, trip.id, user?.name, user?.phone]);

  const available = trip.items.filter((i) => i.left !== 0 || i.id === f.itemId);
  const item: Item | undefined = trip.items.find((i) => i.id === f.itemId);
  const max = item?.left ?? 1000;
  const cat = item ? categoryInfo(catalog.data?.categories, item.category, item.subcategory) : null;
  const texts = catalog.data?.texts;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!item) return setError('Pilih barang.');
    if (max === 0) return setError('Barang ini sudah habis.');
    if (f.quantity < 1 || f.quantity > max) return setError(`Jumlah 1 sampai ${max}.`);
    if (!f.recipientName.trim() || !f.recipientPhone.trim() || !f.recipientAddress.trim()) return setError('Lengkapi data penerima.');
    if (!user) {
      // Sign up at the request (1.5): the draft travels with the link and reopens this form.
      onOpenChange(false);
      signIn({
        askContact: true,
        draft: f,
        next: window.location.pathname,
        title: 'Satu langkah lagi',
        reason: 'Masuk atau daftar untuk mengirim request. Request Anda tersimpan dan terbuka lagi setelah masuk.',
      });
      return;
    }
    setBusy(true);
    try {
      const r = unwrap(
        await createRequestFn({
          data: {
            kind: 'barang',
            tripId: trip.id,
            itemId: item.id,
            quantity: f.quantity,
            note: f.note,
            recipientName: f.recipientName,
            recipientPhone: f.recipientPhone,
            recipientAddress: f.recipientAddress,
          },
        }),
      );
      toast.success('Request terkirim. Penyedia akan menjawab lewat email dan halaman order.');
      onOpenChange(false);
      await qc.invalidateQueries();
      navigate({ href: `/orders/${r.orderId}` });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>Request barang</DialogTitle>
            <DialogDescription>{trip.title}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field id="br-item" label="Barang" required>
              <Select value={f.itemId} onChange={(e) => set({ itemId: e.target.value, quantity: 1 })}>
                <option value="">Pilih barang</option>
                {available.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title} · {formatMoney(i.price, trip.currency)}
                    {i.left != null ? ` · tersisa ${i.left}` : ''}
                  </option>
                ))}
              </Select>
            </Field>

            {item && (
              <div className="flex items-center gap-3 rounded-2xl border border-border p-3">
                {item.imageUrl && <img src={item.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-navy">{item.title}</p>
                  <p className="text-xs text-slate-500">
                    {formatMoney(item.price, trip.currency)} / pcs{item.left != null ? ` · tersisa ${item.left}` : ''}
                  </p>
                </div>
                <Stepper value={f.quantity} max={max} onChange={(quantity) => set({ quantity })} />
              </div>
            )}
            {item && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <span className="text-slate-500">Perkiraan harga barang ({f.quantity} pcs)</span>
                <span className="font-extrabold text-navy">{formatMoney(Math.round(item.price * f.quantity * 100) / 100, trip.currency)}</span>
              </div>
            )}
            {cat?.customsWarning && (
              <Notice tone="amber">
                <PlainText text={texts?.customs_warning} />
              </Notice>
            )}

            <Field id="br-note" label="Catatan" hint="Opsional: warna, ukuran, varian.">
              <Textarea value={f.note} onChange={(e) => set({ note: e.target.value })} maxLength={1000} className="min-h-[72px]" />
            </Field>
            <fieldset className="space-y-3">
              <legend className="mb-1 text-sm font-bold text-navy">Penerima</legend>
              <Field id="br-name" label="Nama penerima" required>
                <Input value={f.recipientName} onChange={(e) => set({ recipientName: e.target.value })} maxLength={80} autoComplete="name" />
              </Field>
              <Field id="br-phone" label="Nomor HP penerima" required>
                <Input type="tel" value={f.recipientPhone} onChange={(e) => set({ recipientPhone: e.target.value })} maxLength={32} autoComplete="tel" placeholder="+62 812 3456 7890" />
              </Field>
              <Field id="br-address" label="Alamat penerima" required>
                <Textarea value={f.recipientAddress} onChange={(e) => set({ recipientAddress: e.target.value })} maxLength={500} className="min-h-[72px]" autoComplete="street-address" />
              </Field>
            </fieldset>

            <Notice>
              <PlainText text={texts?.barang_not_reserved} />
            </Notice>
            <Steps text={texts?.how_it_works} />
            <p className="flex items-start gap-1.5 text-xs text-slate-500">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {texts?.safety_reminder}{' '}
                <a href="/safety" className="font-semibold text-teal-700 underline">
                  Panduan aman
                </a>
              </span>
            </p>
            {error && (
              <p role="alert" className="text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Kembali
            </Button>
            <Button type="submit" variant="accent" disabled={busy || !item || max === 0}>
              {busy ? 'Mengirim…' : user ? 'Kirim request' : 'Lanjut kirim request'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function blank(tripId: string, itemId: string | null): BarangDraft {
  return { kind: 'barang', tripId, itemId: itemId ?? '', quantity: 1, note: '', recipientName: '', recipientPhone: '', recipientAddress: '' };
}

function Stepper({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  const clamp = (n: number) => Math.min(Math.max(1, n), Math.max(1, max));
  return (
    <div className="flex shrink-0 items-center rounded-xl border border-border bg-white" role="group" aria-label="Jumlah">
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={value <= 1}
        className="flex h-10 w-10 items-center justify-center text-navy disabled:opacity-30"
        aria-label="Kurangi jumlah"
      >
        <Minus className="h-4 w-4" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Math.floor(Number(e.target.value));
          onChange(Number.isFinite(n) ? clamp(n) : 1);
        }}
        className="h-10 w-12 border-x border-border bg-transparent text-center text-sm font-bold [appearance:textfield] focus-visible:outline-none [&::-webkit-inner-spin-button]:appearance-none"
        aria-label="Jumlah"
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={value >= max}
        className="flex h-10 w-10 items-center justify-center text-navy disabled:opacity-30"
        aria-label="Tambah jumlah"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

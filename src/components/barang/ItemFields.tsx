import * as React from 'react';
import type { ItemInput } from '@/backend/trips/service';
import type { Category } from '@/lib/domain/categories';
import { Field, Input, Select } from '@/components/ui/form';
import { CategorySelect, COUNTRIES, COUNTRY_LABEL, isOther, type Country } from './common';

/** An item being written in the browser: strings as typed, checked by `toItemInput` before sending. */
export type ItemDraft = {
  key: string;
  image: string | null;
  video: string | null;
  title: string;
  price: string;
  quantity: string;
  category: string;
  subcategory: string;
  boughtIn: Country;
};

let seq = 0;
export const emptyDraft = (boughtIn: Country, keep?: Pick<ItemDraft, 'category' | 'subcategory'>): ItemDraft => ({
  key: `d${++seq}`,
  image: null,
  video: null,
  title: '',
  price: '',
  quantity: '',
  category: keep?.category ?? '',
  subcategory: keep?.subcategory ?? '',
  boughtIn,
});

export type DraftErrors = Partial<Record<'image' | 'title' | 'price' | 'quantity' | 'category', string>>;

const num = (s: string) => Number(s.replace(',', '.'));

/** The checks the server makes too (src/backend/trips/service.ts itemInput), as messages next to the fields. */
export function draftErrors(d: ItemDraft, opts: { needImage: boolean }): DraftErrors {
  const e: DraftErrors = {};
  if (opts.needImage && !d.image) e.image = 'Tambahkan foto.';
  if (!d.title.trim()) e.title = 'Isi nama barang.';
  if (d.price.trim() === '' || !Number.isFinite(num(d.price)) || num(d.price) < 0) e.price = 'Isi harga.';
  if (d.quantity.trim() && (!Number.isInteger(num(d.quantity)) || num(d.quantity) < 1)) e.quantity = 'Jumlah minimal 1, atau kosongkan.';
  if (!d.subcategory) e.category = 'Pilih kategori.';
  return e;
}

/** The draft as the server function's input. The image is the data URL just taken, if any. */
export function draftToInput(d: ItemDraft): Omit<ItemInput, 'image'> & { image?: string } {
  return {
    title: d.title.trim().slice(0, 120),
    price: num(d.price),
    quantity: d.quantity.trim() ? num(d.quantity) : null,
    category: d.category,
    subcategory: d.subcategory,
    boughtIn: d.boughtIn,
    ...(d.image?.startsWith('data:') ? { image: d.image } : {}),
  };
}

/** Title, price, optional quantity, category and country bought (backlog 2.2, 4.4). */
export function ItemFields({
  draft,
  set,
  categories,
  currency,
  errors,
  idPrefix,
  autoFocusPrice,
}: {
  draft: ItemDraft;
  set: (patch: Partial<ItemDraft>) => void;
  categories: Category[];
  currency: string;
  errors: DraftErrors;
  idPrefix: string;
  autoFocusPrice?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field id={`${idPrefix}-price`} label={`Harga (${currency})`} required error={errors.price}>
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          autoFocus={autoFocusPrice}
          value={draft.price}
          onChange={(e) => set({ price: e.target.value })}
          placeholder="0"
        />
      </Field>
      <Field id={`${idPrefix}-quantity`} label="Jumlah" hint={<><span className="max-md:hidden">Kosongkan jika tidak dibatasi.</span>
<span className="md:hidden">Kosong = tanpa batas.</span></>} error={errors.quantity}>
        <Input type="number" inputMode="numeric" min={1} step={1} value={draft.quantity} onChange={(e) => set({ quantity: e.target.value })} placeholder="∞" />
      </Field>
      <Field id={`${idPrefix}-title`} label="Nama barang" required error={errors.title} className="col-span-2">
        <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} placeholder="cth. Kurma Ajwa 1 kg" />
      </Field>
      <Field
        id={`${idPrefix}-category`}
        label="Kategori"
        required
        error={errors.category}
        hint={draft.subcategory && isOther(draft.subcategory) ? 'Lainnya: pilih subkategori yang lebih tepat jika ada.' : undefined}
        className="col-span-2 sm:col-span-1"
      >
        <CategorySelect categories={categories} value={draft.subcategory} onChange={(p) => set(p)} />
      </Field>
      <Field id={`${idPrefix}-boughtIn`} label="Dibeli di" required className="col-span-2 sm:col-span-1">
        <Select value={draft.boughtIn} onChange={(e) => set({ boughtIn: e.target.value as Country })}>
          {COUNTRIES.map((c) => (
            <option key={c} value={c}>
              {COUNTRY_LABEL[c]}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

/** Keeps the first field with an error in view after a failed save. */
export function useScrollToError() {
  return React.useCallback((root: HTMLElement | null) => {
    const el = root?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (el && 'focus' in el) el.focus({ preventScroll: true });
  }, []);
}

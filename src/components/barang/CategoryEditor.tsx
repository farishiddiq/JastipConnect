import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { saveCategoriesFn } from '@/backend/items/functions';
import type { Category } from '@/lib/domain/categories';
import { Button } from '@/components/ui/button';
import { Checkbox, Input } from '@/components/ui/form';
import { Card, Skeleton } from '@/components/ui/misc';
import { useIsMobile } from '@/hooks/useIsMobile';
import { cn } from '@/lib/utils';
import { errorMessage, unwrap } from '@/lib/errors';
import { CATALOG_KEY, useCatalog } from './common';

/** A key from a label: "Kartu & koleksi" → "kartu_koleksi". Existing keys never change (items store them). */
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 30) || 'kategori';

function uniqueKey(base: string, taken: string[]) {
  let k = base;
  for (let i = 2; taken.includes(k); i++) k = `${base}_${i}`;
  return k;
}

/**
 * The admin's editor for the category list (setting `categories`, backlog 2.2). Labels and the customs warning
 * can change; new categories and subcategories get keys from their labels; every category keeps "Lainnya".
 * Mounted on the admin page.
 */
export function CategoryEditor() {
  const catalog = useCatalog();
  const qc = useQueryClient();
  const [list, setList] = React.useState<Category[] | null>(null);
  // Phones: one category open at a time, the others show a summary.
  const mobile = useIsMobile();
  const [openKey, setOpenKey] = React.useState<string | null | undefined>(undefined);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (catalog.data && !list) setList(structuredClone(catalog.data.categories));
  }, [catalog.data, list]);

  if (!list) return <Skeleton className="h-64" />;

  const update = (i: number, patch: Partial<Category>) => setList((l) => l!.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const setSub = (i: number, subs: Category['subcategories']) => update(i, { subcategories: subs });

  function addCategory() {
    const key = uniqueKey('kategori_baru', list!.map((c) => c.key));
    setOpenKey(key);
    setList([...list!, { key, label: 'Kategori baru', customsWarning: false, subcategories: [{ key: `${key}.lainnya`, label: 'Lainnya' }] }]);
  }

  function addSub(i: number, label: string) {
    const c = list![i];
    const key = `${c.key}.${uniqueKey(slug(label), c.subcategories.map((s) => s.key.split('.')[1]))}`;
    // New subcategories go before "Lainnya", which stays last.
    const others = c.subcategories.filter((s) => s.key !== `${c.key}.lainnya`);
    const lainnya = c.subcategories.filter((s) => s.key === `${c.key}.lainnya`);
    setSub(i, [...others, { key, label }, ...lainnya]);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      // A new category takes its key from its final label.
      const fixed = list!.map((c) => {
        if (catalog.data!.categories.some((o) => o.key === c.key) || !c.key.startsWith('kategori_baru')) return c;
        const key = uniqueKey(slug(c.label), list!.filter((o) => o !== c).map((o) => o.key));
        return { ...c, key, subcategories: c.subcategories.map((s) => ({ ...s, key: `${key}.${s.key.split('.')[1]}` })) };
      });
      unwrap(await saveCategoriesFn({ data: { categories: fixed } }));
      setList(fixed);
      await qc.invalidateQueries({ queryKey: CATALOG_KEY });
      toast.success('Daftar kategori disimpan.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        <span className="max-md:hidden">
          Kategori dan subkategori untuk barang dan isi titipan. Setiap kategori punya "Lainnya". Menghapus kategori tidak
          mengubah barang lama: barang itu tampil sebagai "Lainnya" sampai penyedia mengubahnya.
        </span>
        <span className="md:hidden">Kategori yang dihapus tampil sebagai "Lainnya".</span>
      </p>
      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
      {list.map((c, i) => {
        const open = !mobile || c.key === (openKey === undefined ? list[0]?.key : openKey);
        return (
        <Card key={c.key} className="space-y-3 p-4 lg:border lg:border-border lg:shadow-none">
          <div className="flex items-center gap-2">
            {mobile && (
              <button
                type="button"
                className="-ml-1 flex h-9 w-7 shrink-0 items-center justify-center text-slate-500"
                aria-expanded={open}
                aria-label={`Subkategori ${c.label}`}
                onClick={() => setOpenKey(open ? null : c.key)}
              >
                <ChevronRight className={cn('h-4 w-4 transition-transform', open && 'rotate-90')} aria-hidden />
              </button>
            )}
            <Input aria-label="Nama kategori" value={c.label} maxLength={60} onChange={(e) => update(i, { label: e.target.value })} className="font-bold" />
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-red-600 hover:bg-red-50"
              aria-label={`Hapus kategori ${c.label}`}
              disabled={list.length <= 1}
              onClick={() => setList(list.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
          <Checkbox
            checked={c.customsWarning}
            onChange={(e) => update(i, { customsWarning: e.target.checked })}
            label="Tampilkan peringatan bea cukai"
          />
          {!open && (
            <button type="button" className="block w-full truncate pl-8 text-left text-sm text-slate-500" onClick={() => setOpenKey(c.key)}>
              {c.subcategories.length} subkategori · {c.subcategories.map((s) => s.label).join(', ')}
            </button>
          )}
          {open && (
          <>
          <ul className="space-y-2">
            {c.subcategories.map((s, k) => {
              const isOther = s.key === `${c.key}.lainnya`;
              return (
                <li key={s.key} className="flex items-center gap-2">
                  <Input
                    aria-label={`Subkategori ${k + 1} dari ${c.label}`}
                    value={s.label}
                    maxLength={80}
                    className="h-9"
                    onChange={(e) => setSub(i, c.subcategories.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)))}
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Hapus subkategori ${s.label}`}
                    disabled={isOther}
                    title={isOther ? '"Lainnya" selalu ada' : undefined}
                    onClick={() => setSub(i, c.subcategories.filter((_, j) => j !== k))}
                  >
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
          <AddSub onAdd={(label) => addSub(i, label)} />
          </>
          )}
        </Card>
        );
      })}
      </div>
      <Button variant="soft" className="w-full" onClick={addCategory} disabled={list.length >= 40}>
        <Plus /> Tambah kategori
      </Button>
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setList(structuredClone(catalog.data!.categories))} disabled={busy}>
          Batalkan perubahan
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? 'Menyimpan…' : 'Simpan kategori'}
        </Button>
      </div>
    </div>
  );
}

function AddSub({ onAdd }: { onAdd: (label: string) => void }) {
  const [label, setLabel] = React.useState('');
  const add = () => {
    if (!label.trim()) return;
    onAdd(label.trim());
    setLabel('');
  };
  return (
    <div className="flex gap-2">
      <Input
        aria-label="Subkategori baru"
        placeholder="Subkategori baru"
        value={label}
        maxLength={80}
        className="h-9"
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
      />
      <Button variant="outline" size="sm" onClick={add}>
        <Plus /> Tambah
      </Button>
    </div>
  );
}

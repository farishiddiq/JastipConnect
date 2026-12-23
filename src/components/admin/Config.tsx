import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminSettingsFn, adminTextsFn, saveSettingFn, saveTextFn } from '@/backend/admin/functions';
import { formatDateTime } from '@/components/layout/format';
import { TextBlock } from '@/components/legal/TextBlock';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/misc';
import type { RateAction, SettingKey } from '@/lib/domain/settings';
import { TEXT_KEYS, TEXT_LABELS, type TextKey } from '@/lib/domain/texts';
import { Empty, useAdminAction } from './shared';

/** Edits the product owner's texts. Each save is a new version; older versions stay (backlog 1.3). */
export function TextsPanel() {
  const q = useQuery({ queryKey: ['admin', 'texts'], queryFn: () => adminTextsFn() });
  const [key, setKey] = React.useState<TextKey>('terms');
  const current = q.data?.find((t) => t.key === key);
  const [body, setBody] = React.useState('');
  const [preview, setPreview] = React.useState(false);
  React.useEffect(() => {
    if (current) setBody(current.body);
  }, [current?.key, current?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useAdminAction((d: { key: TextKey; body: string }) => saveTextFn({ data: d }), 'Versi baru disimpan.');
  if (!q.data) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <Card className="space-y-3 p-5">
        <Field id="text-key" label="Teks">
          <Select value={key} onChange={(e) => setKey(e.target.value as TextKey)}>
            {TEXT_KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </Field>
        <p className="text-sm text-slate-500">{TEXT_LABELS[key]}</p>
        <p className="text-xs text-slate-500">
          <span className="max-md:hidden">Teks biasa: baris kosong memisahkan paragraf, baris diawali "- " menjadi butir daftar. HTML tidak dipakai.</span>
<span className="md:hidden">Baris kosong = paragraf, "- " = butir. Tanpa HTML.</span>
        </p>
        {preview ? (
          <div className="rounded-xl border border-border p-4">
            <TextBlock body={body} />
          </div>
        ) : (
          <Field id="text-body" label={`Isi (versi ${current?.version ?? 0} saat ini)`}>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[360px] font-mono text-[13px] max-md:font-sans max-md:leading-[19px]" />
          </Field>
        )}
        <div className="flex flex-wrap gap-2">
          {key === 'terms' ? (
            <ConfirmButton
              disabled={save.isPending || !body.trim() || body === current?.body}
              title="Simpan syarat baru?"
              description="Semua pengguna diminta menyetujui ulang."
              confirmLabel="Ya, simpan"
              onConfirm={() => save.mutate({ key, body })}
            >
              Simpan versi baru
            </ConfirmButton>
          ) : (
            <Button onClick={() => save.mutate({ key, body })} disabled={save.isPending || !body.trim() || body === current?.body}>
              Simpan versi baru
            </Button>
          )}
          <Button variant="outline" onClick={() => setPreview((p) => !p)}>
            {preview ? 'Ubah' : 'Pratinjau'}
          </Button>
        </div>
      </Card>
      <Card className="p-5">
        <h3 className="font-bold text-navy">Versi</h3>
        {current?.versions.length ? (
          <ul className="mt-2 space-y-1.5 text-sm">
            {current.versions.map((v) => (
              <li key={v.version} className="flex justify-between gap-2">
                <span className="font-semibold">v{v.version}</span>
                <span className="text-right text-slate-500">
                  {formatDateTime(v.createdAt)}
                  {v.by ? ` · ${v.by}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Masih teks awal (versi 0).</p>
        )}
      </Card>
    </div>
  );
}

const NUMBER_SETTINGS: { key: SettingKey; label: string; unit: string }[] = [
  { key: 'holdHours', label: 'Lama request menahan kg', unit: 'jam' },
  { key: 'freeActiveTrips', label: 'Trip aktif untuk akun gratis', unit: 'trip' },
  { key: 'paymentDetailDelayHours', label: 'Jeda sebelum rekening baru berlaku', unit: 'jam' },
  { key: 'newBuyerMaxPending', label: 'Request menunggu maksimum untuk klien baru', unit: 'request' },
  { key: 'newProviderBelow', label: 'Label "Baru" di bawah order selesai', unit: 'order' },
];

const RATE_LABEL: Record<RateAction, string> = {
  signIn: 'Minta link masuk',
  code: 'Minta kode telepon',
  signUp: 'Daftar akun baru',
  request: 'Kirim request',
  report: 'Kirim laporan',
  message: 'Kirim pesan',
  lead: 'Pengajuan kerja sama',
};

/** Every setting except categories (Barang workstream's CategoryEditor). */
export function SettingsPanel({ categoryEditor }: { categoryEditor?: React.ReactNode }) {
  const q = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => adminSettingsFn() });
  const save = useAdminAction((d: { key: SettingKey; value: unknown }) => saveSettingFn({ data: d }), 'Pengaturan disimpan.');
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const [rates, setRates] = React.useState<Record<string, { max: number; windowMinutes: number }> | null>(null);
  React.useEffect(() => {
    if (q.data) setRates(q.data.rateLimits);
  }, [q.data]);
  if (!q.data) return null;
  const s = q.data;
  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <h3 className="font-bold text-navy">Angka</h3>
        {NUMBER_SETTINGS.map(({ key, label, unit }) => {
          const value = draft[key] ?? String(s[key]);
          return (
            <form
              key={key}
              className="flex flex-wrap items-end gap-2 max-md:flex-nowrap"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate({ key, value: Number(value) });
              }}
            >
              <Field id={`set-${key}`} label={`${label} (${unit})`} className="w-56 max-md:w-auto max-md:flex-1">
                <Input type="number" min={0} value={value} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
              </Field>
              <Button type="submit" variant="outline" disabled={value === String(s[key]) || save.isPending}>
                Simpan
              </Button>
            </form>
          );
        })}
        <Checkbox
          checked={s.paidPlansEnabled}
          onChange={(e) => save.mutate({ key: 'paidPlansEnabled', value: e.target.checked })}
          label="Paket berbayar aktif"
          description={<><span className="max-md:hidden">Menampilkan halaman Harga, boost, slot, Pro dan Promoted. Checkout tetap simulasi sampai ada metode pembayaran.</span>
<span className="md:hidden">Tampilkan Harga dan paket. Checkout masih simulasi.</span></>}
        />
      </Card>
      <Card className="space-y-3 p-5">
        <h3 className="font-bold text-navy">Batas percobaan (per pengguna dan per IP)</h3>
        <p className="!mb-[-4px] flex justify-end gap-2 text-sm text-slate-500 md:hidden" aria-hidden>
          <span className="w-16">Maks.</span>
          <span className="w-[72px]">per menit</span>
        </p>
        {rates &&
          (Object.keys(RATE_LABEL) as RateAction[]).map((k) => (
            <div key={k} className="flex flex-wrap items-end gap-2 max-md:flex-nowrap max-md:items-center max-md:!mt-2 max-md:[&_input]:h-9 max-md:[&_input]:px-2.5 max-md:[&_label]:sr-only">
              <span className="w-48 pb-3 text-sm font-semibold text-navy max-md:min-w-0 max-md:flex-1 max-md:pb-0 max-md:font-normal">{RATE_LABEL[k]}</span>
              <Field id={`rate-${k}-max`} label="Maks." className="w-24 max-md:w-16">
                <Input type="number" min={1} value={rates[k]?.max ?? 1} onChange={(e) => setRates({ ...rates, [k]: { ...rates[k], max: Number(e.target.value) } })} />
              </Field>
              <Field id={`rate-${k}-win`} label="per menit" className="w-28 max-md:w-[72px]">
                <Input
                  type="number"
                  min={1}
                  value={rates[k]?.windowMinutes ?? 1}
                  onChange={(e) => setRates({ ...rates, [k]: { ...rates[k], windowMinutes: Number(e.target.value) } })}
                />
              </Field>
            </div>
          ))}
        <Button variant="outline" onClick={() => save.mutate({ key: 'rateLimits', value: rates })} disabled={save.isPending}>
          Simpan batas
        </Button>
      </Card>
      <Card className="p-5">
        <h3 className="font-bold text-navy">Kategori</h3>
        {categoryEditor ?? <Empty>Editor kategori dipasang dari workstream Barang (CategoryEditor).</Empty>}
      </Card>
    </div>
  );
}

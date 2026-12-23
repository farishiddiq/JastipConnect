import * as React from 'react';
import { ArrowLeft, ImagePlus, Plane, ShoppingBag, X } from 'lucide-react';
import type { PublicTrip } from '@/backend/views';
import { PlainText } from '@/components/listing/display';
import { COUNTRIES, coverFor, CURRENCIES, todayKey, type CountryCode, type Currency } from '@/components/listing/format';
import { useCatalog } from '@/components/listing/useCatalog';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/misc';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form';
import { fileToWebpDataUrl } from '@/lib/image';
import { cn } from '@/lib/utils';

/** What the wizard sends: the shape of `tripInput` (src/backend/trips/service.ts). */
export type TripFormValue = {
  kind: 'bagasi' | 'barang';
  title: string;
  originCity: string;
  originCountry: CountryCode;
  destinationCity: string;
  destinationCountry: CountryCode;
  departureDate: string;
  arrivalDate: string;
  deadline: string;
  currency: Currency;
  totalKg: number | null;
  pricePerKg: number | null;
  acceptedCategories: string[];
  acknowledgeProhibited: true;
  paymentDue: 'after_handover' | 'after_shipping';
  notes: string | null;
  coverImage: string | null;
};

type State = Omit<TripFormValue, 'totalKg' | 'pricePerKg' | 'acknowledgeProhibited' | 'notes'> & {
  totalKg: string;
  pricePerKg: string;
  notes: string;
  ack: boolean;
};

function fromTrip(t: PublicTrip | undefined): State {
  return {
    kind: t?.kind ?? 'bagasi',
    title: t?.title ?? '',
    originCity: t?.origin.city ?? '',
    originCountry: (t?.origin.country as CountryCode) ?? 'SA',
    destinationCity: t?.destination.city ?? '',
    destinationCountry: (t?.destination.country as CountryCode) ?? 'ID',
    departureDate: t?.departureDate ?? '',
    arrivalDate: t?.arrivalDate ?? '',
    deadline: t?.deadline ?? '',
    currency: (t?.currency as Currency) ?? 'SAR',
    totalKg: t?.totalKg != null ? String(t.totalKg) : '',
    pricePerKg: t?.pricePerKg != null ? String(t.pricePerKg) : '',
    acceptedCategories: t?.acceptedCategories ?? [],
    paymentDue: t?.paymentDue ?? 'after_handover',
    notes: t?.notes ?? '',
    coverImage: null,
    ack: false,
  };
}

/** The country of a city from the list, so choosing a city fills in its country. */
const countryOf = (city: string) => COUNTRIES.find((c) => c.cities.some((x) => x.toLowerCase() === city.trim().toLowerCase()))?.code;

type Errors = Partial<Record<keyof State, string>>;

/** The same date rules as the server (deadline ≤ departure, backlog 2.1). */
function validate(s: State, step: number, editing: boolean): Errors {
  const e: Errors = {};
  if (step === 1) {
    if (!s.title.trim()) e.title = 'Isi judul trip.';
    if (!s.originCity.trim()) e.originCity = 'Isi kota asal.';
    if (!s.destinationCity.trim()) e.destinationCity = 'Isi kota tujuan.';
    if (s.originCity.trim().toLowerCase() === s.destinationCity.trim().toLowerCase() && s.originCountry === s.destinationCountry) e.destinationCity = 'Asal dan tujuan sama.';
    if (!s.departureDate) e.departureDate = 'Isi tanggal berangkat.';
    if (!s.arrivalDate) e.arrivalDate = 'Isi tanggal tiba.';
    else if (s.departureDate && s.arrivalDate < s.departureDate) e.arrivalDate = 'Tanggal tiba tidak boleh sebelum berangkat.';
    if (!s.deadline) e.deadline = 'Isi batas.';
    else if (s.departureDate && s.deadline > s.departureDate) e.deadline = 'Batas tidak boleh setelah tanggal berangkat.';
    else if (!editing && s.deadline < todayKey()) e.deadline = 'Batas sudah lewat.';
  }
  if (step === 2 && s.kind === 'bagasi') {
    if (!(Number(s.totalKg) > 0) || Number(s.totalKg) > 1000) e.totalKg = 'Isi kg antara 0 dan 1000.';
    if (s.pricePerKg === '' || !(Number(s.pricePerKg) >= 0)) e.pricePerKg = 'Isi harga per kg.';
    if (!s.acceptedCategories.length) e.acceptedCategories = 'Pilih minimal satu kategori yang diterima.';
  }
  if (step === 3 && !s.ack) e.ack = 'Centang pernyataan barang terlarang.';
  return e;
}

const STEP_TITLES = ['Jenis trip', 'Rute dan tanggal', 'Kapasitas dan harga', 'Detail dan konfirmasi'];

/**
 * Trip create and edit wizard for both kinds (backlog 2.1, 2.3, 2.4). Barang items are added on the next screen
 * (workstream B). The server repeats every check.
 */
export function TripForm({ trip, busy, error, onSubmit }: { trip?: PublicTrip; busy: boolean; error: string | null; onSubmit: (v: TripFormValue) => void }) {
  const editing = !!trip;
  const catalog = useCatalog();
  const [s, setS] = React.useState<State>(() => fromTrip(trip));
  const [step, setStep] = React.useState(editing ? 1 : 0);
  const [errors, setErrors] = React.useState<Errors>({});
  const [photoBusy, setPhotoBusy] = React.useState(false);
  const top = React.useRef<HTMLDivElement>(null);
  const set = (patch: Partial<State>) => setS((p) => ({ ...p, ...patch }));

  const steps = [...(editing ? [] : [0]), 1, ...(s.kind === 'bagasi' ? [2] : []), 3];
  const index = steps.indexOf(step);
  const go = (to: number) => {
    setStep(to);
    setErrors({});
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  function next(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate(s, step, editing);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (index < steps.length - 1) return go(steps[index + 1]);
    onSubmit({
      kind: s.kind,
      title: s.title.trim(),
      originCity: s.originCity.trim(),
      originCountry: s.originCountry,
      destinationCity: s.destinationCity.trim(),
      destinationCountry: s.destinationCountry,
      departureDate: s.departureDate,
      arrivalDate: s.arrivalDate,
      deadline: s.deadline,
      currency: s.currency,
      totalKg: s.kind === 'bagasi' ? Number(s.totalKg) : null,
      pricePerKg: s.kind === 'bagasi' ? Number(s.pricePerKg) : null,
      acceptedCategories: s.kind === 'bagasi' ? s.acceptedCategories : [],
      acknowledgeProhibited: true,
      paymentDue: s.paymentDue,
      notes: s.notes.trim() || null,
      coverImage: s.coverImage,
    });
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoBusy(true);
    try {
      set({ coverImage: await fileToWebpDataUrl(file) });
    } catch {
      setErrors({ coverImage: 'Foto tidak bisa dibaca. Coba foto lain.' });
    } finally {
      setPhotoBusy(false);
    }
  }

  const cities = COUNTRIES.flatMap((c) => c.cities);
  const deadlineLabel = s.kind === 'bagasi' ? 'Batas drop-off' : 'Batas pesan';

  return (
    <form onSubmit={next} noValidate className={cn(!editing && 'max-md:pb-20')}>
      <div ref={top} className="mb-4 scroll-mt-24">
        <div className={cn(editing ? 'md:flex md:flex-row-reverse md:items-baseline md:justify-between' : 'flex flex-row-reverse items-baseline justify-between')}>
          <p className="num text-sm text-slate-500">
            Langkah {index + 1} dari {steps.length}
          </p>
          <h2 className="text-xl font-bold text-navy max-md:text-[1rem]/[1.375rem]">{STEP_TITLES[step]}</h2>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden>
          {steps.map((x, i) => (
            <span key={x} className={cn('h-1 flex-1 rounded-full', i <= index ? 'bg-teal-500' : 'bg-slate-200')} />
          ))}
        </div>
      </div>

      <Card className={cn('space-y-4 p-4 sm:p-6', step === 0 && 'max-md:bg-transparent max-md:p-0 max-md:shadow-none')}>
        {step === 0 && (
          <div role="radiogroup" aria-label="Jenis trip" className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ['bagasi', 'Jastip Bagasi', 'Jual sisa bagasi per kg. Klien menitip, Anda menimbang saat serah terima.', 'Jual sisa bagasi per kg.', Plane],
                ['barang', 'Jastip Barang', 'Belikan barang untuk klien. Barang ditambahkan di langkah berikutnya.', 'Belikan barang untuk klien.', ShoppingBag],
              ] as const
            ).map(([k, label, text, short, Icon]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={s.kind === k}
                onClick={() => set({ kind: k })}
                className={cn(
                  'flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500',
                  s.kind === k ? 'border-teal-500 bg-teal-50 ring-1 ring-teal-500' : 'border-border bg-white hover:bg-slate-50',
                )}
              >
                <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-teal-700', s.kind === k ? 'bg-white' : 'bg-teal-50')}>
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-navy">{label}</span>
                  <span className="mt-0.5 block text-sm text-slate-600 max-md:hidden">{text}</span>
                  <span className="mt-0.5 block text-sm text-slate-600 md:hidden">{short}</span>
                </span>
                <span
                  className={cn('flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2', s.kind === k ? 'border-teal-500' : 'border-slate-200 bg-white')}
                  aria-hidden
                >
                  {s.kind === k && <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />}
                </span>
              </button>
            ))}
          </div>
        )}

        {step === 1 && (
          <>
            <Field id="trip-title" label="Judul" required error={errors.title} hint="Contoh: Bagasi kosong 20 kg Riyadh → Jakarta">
              <Input maxLength={120} value={s.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4">
              <Field id="trip-ocity" label="Kota asal" required error={errors.originCity}>
                <Input list="trip-cities" maxLength={60} value={s.originCity} onChange={(e) => set({ originCity: e.target.value, originCountry: countryOf(e.target.value) ?? s.originCountry })} />
              </Field>
              <Field id="trip-ocountry" label="Negara asal" required>
                <Select value={s.originCountry} onChange={(e) => set({ originCountry: e.target.value as CountryCode })}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="trip-dcity" label="Kota tujuan" required error={errors.destinationCity}>
                <Input list="trip-cities" maxLength={60} value={s.destinationCity} onChange={(e) => set({ destinationCity: e.target.value, destinationCountry: countryOf(e.target.value) ?? s.destinationCountry })} />
              </Field>
              <Field id="trip-dcountry" label="Negara tujuan" required>
                <Select value={s.destinationCountry} onChange={(e) => set({ destinationCountry: e.target.value as CountryCode })}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-x-4">
              <Field id="trip-dep" label="Berangkat" required error={errors.departureDate}>
                <Input type="date" min={editing ? undefined : todayKey()} value={s.departureDate} onChange={(e) => set({ departureDate: e.target.value })} />
              </Field>
              <Field id="trip-arr" label="Tiba" required error={errors.arrivalDate}>
                <Input type="date" min={s.departureDate || undefined} value={s.arrivalDate} onChange={(e) => set({ arrivalDate: e.target.value })} />
              </Field>
              <Field id="trip-deadline" className="max-sm:col-span-2" label={deadlineLabel} required error={errors.deadline} hint="Paling lambat tanggal berangkat.">
                <Input type="date" max={s.departureDate || undefined} value={s.deadline} onChange={(e) => set({ deadline: e.target.value })} />
              </Field>
            </div>
            <Field id="trip-currency" label="Mata uang" required>
              <Select value={s.currency} onChange={(e) => set({ currency: e.target.value as Currency })}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <datalist id="trip-cities">
              {cities.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4">
              <Field id="trip-kg" label="Total kg" required error={errors.totalKg}>
                <Input type="number" inputMode="decimal" min={0.1} max={1000} step={0.1} value={s.totalKg} onChange={(e) => set({ totalKg: e.target.value })} />
              </Field>
              <Field id="trip-price" label={`Harga per kg (${s.currency})`} required error={errors.pricePerKg}>
                <Input type="number" inputMode="decimal" min={0} step="any" value={s.pricePerKg} onChange={(e) => set({ pricePerKg: e.target.value })} />
              </Field>
            </div>
            <fieldset aria-describedby={errors.acceptedCategories ? 'cats-error' : undefined}>
              <legend className="mb-1.5 text-sm font-semibold text-navy">Kategori yang diterima</legend>
              <p className="mb-2 text-[13px] text-slate-500">Yang tidak dicentang ditolak di form request, dengan alasannya.</p>
              {catalog.data ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {catalog.data.categories.map((c) => (
                    <Checkbox
                      key={c.key}
                      className="rounded-xl border border-border p-3"
                      checked={s.acceptedCategories.includes(c.key)}
                      onChange={(e) =>
                        set({ acceptedCategories: e.target.checked ? [...s.acceptedCategories, c.key] : s.acceptedCategories.filter((k) => k !== c.key) })
                      }
                      label={c.label}
                    />
                  ))}
                </div>
              ) : (
                <Skeleton className="h-24" />
              )}
              {errors.acceptedCategories && (
                <p id="cats-error" role="alert" className="mt-1.5 text-[13px] font-medium text-red-600">
                  {errors.acceptedCategories}
                </p>
              )}
            </fieldset>
          </>
        )}

        {step === 3 && (
          <>
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold text-navy">Kapan klien membayar</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['after_handover', s.kind === 'bagasi' ? 'Setelah ditimbang' : 'Setelah dibeli'],
                    ['after_shipping', 'Setelah dikirim'],
                  ] as const
                ).map(([v, label]) => (
                  <label key={v} className={cn('flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm', s.paymentDue === v ? 'border-teal-500 ring-1 ring-teal-500' : 'border-border')}>
                    <input type="radio" name="paymentDue" className="h-5 w-5 accent-teal-600" checked={s.paymentDue === v} onChange={() => set({ paymentDue: v })} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field id="trip-notes" label="Catatan untuk klien" hint="Misalnya titik drop-off atau aturan kemasan.">
              <Textarea maxLength={2000} value={s.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-semibold text-navy">Foto sampul (opsional)</p>
              <div className="flex items-center gap-3">
                <img
                  src={s.coverImage ?? (trip ? coverFor(trip) : coverFor({ coverUrl: null, kind: s.kind, origin: { city: s.originCity }, destination: { city: s.destinationCity } }))}
                  alt=""
                  className="h-20 w-28 rounded-xl object-cover"
                />
                <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-navy focus-within:ring-2 focus-within:ring-teal-500 hover:bg-slate-50">
                  <ImagePlus className="h-4 w-4" aria-hidden /> {photoBusy ? 'Memproses…' : 'Pilih foto'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
                </label>
                {s.coverImage && (
                  <Button variant="ghost" size="icon-sm" aria-label="Hapus foto baru" onClick={() => set({ coverImage: null })}>
                    <X />
                  </Button>
                )}
              </div>
              {errors.coverImage && <p className="mt-1.5 text-[13px] font-medium text-red-600">{errors.coverImage}</p>}
            </div>
            <div className="rounded-2xl bg-slate-100 p-4">
              <p className="mb-2 text-sm font-semibold text-navy">Barang terlarang</p>
              <div className="max-h-48 overflow-y-auto text-sm text-slate-700">{catalog.data ? <PlainText text={catalog.data.texts.prohibited_items} /> : <Skeleton className="h-16" />}</div>
              <Checkbox
                className="mt-3"
                checked={s.ack}
                onChange={(e) => set({ ack: e.target.checked })}
                label="Saya sudah membaca daftar barang terlarang dan tidak akan membawa atau membelikan barang tersebut."
                aria-invalid={errors.ack ? true : undefined}
              />
              {errors.ack && (
                <p role="alert" className="mt-1.5 text-[13px] font-medium text-red-600">
                  {errors.ack}
                </p>
              )}
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
      </Card>

      <div
        className={cn(
          'mt-4 flex items-center justify-between gap-2',
          !editing && 'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:border-t max-md:border-border max-md:bg-white max-md:px-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))] max-md:pt-3',
        )}
      >
        {index > 0 ? (
          <Button variant="ghost" onClick={() => go(steps[index - 1])}>
            <ArrowLeft /> Kembali
          </Button>
        ) : (
          <span className={cn(!editing && 'max-md:hidden')} />
        )}
        <Button type="submit" size="lg" className={cn(!editing && 'max-md:flex-1')} disabled={busy || photoBusy}>
          {index < steps.length - 1 ? 'Lanjut' : busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Simpan draf'}
        </Button>
      </div>
    </form>
  );
}

import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Crown, Handshake, Layers, Megaphone, Plane, Sparkles } from 'lucide-react';
import { createLeadFn } from '@/backend/plans/functions';
import { catalogFn } from '@/backend/trips/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { formatIdr } from '@/components/layout/format';
import { CheckoutDialog } from '@/components/plans/Checkout';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Badge, Card } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';
import { PLANS, type PlanKind } from '@/lib/domain/plans';
import { errorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** Pricing (kept paid plans, behind the `paidPlansEnabled` setting) and the partnership enquiry form. */
export const Route = createFileRoute('/harga')({
  head: () => ({ meta: [{ title: 'Harga · JastipConnect' }] }),
  component: PricingPage,
});

const ICON: Record<PlanKind, React.ElementType> = { boost: Sparkles, nff_single: Plane, nff_block: Layers, pro: Crown, promoted: Megaphone };

function PricingPage() {
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => catalogFn() });
  const { user, providerGaps } = useMe();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const [buying, setBuying] = React.useState<PlanKind | null>(null);
  const start = (kind: PlanKind) => {
    if (!user) return signIn({ next: '/harga', reason: 'Masuk untuk membeli paket.' });
    if (providerGaps.length) return void navigate({ to: '/become-provider' });
    setBuying(kind);
  };
  if (catalog.isLoading) return <div className="container py-12" />;
  const enabled = catalog.data?.paidPlansEnabled;

  return (
    <div className="container py-8 sm:py-14">
      <header className="mx-auto max-w-2xl text-center">
        <Badge tone="teal" className="mx-auto">
          Fitur inti gratis
        </Badge>
        <h1 className="mt-4 text-[2rem] font-bold leading-[1.1] max-md:text-[1.75rem] text-navy sm:text-5xl">Gratis untuk mulai.</h1>
        <p className="mt-3 text-[15px] text-slate-600 sm:text-lg">
          Klien selalu gratis. {catalog.data?.texts.free_limit} Order tidak pernah dibatasi.
        </p>
      </header>

      {enabled ? (
        <>
          <section className="mx-auto mt-10 grid max-w-6xl gap-4 lg:grid-cols-2" aria-label="Langganan">
            <PlanCard kind="pro" highlight onBuy={() => start('pro')} />
            <PlanCard kind="promoted" onBuy={() => start('promoted')} />
          </section>
          <section className="mx-auto mt-10 max-w-6xl" aria-labelledby="per-listing">
            <h2 id="per-listing" className="text-xl font-bold text-navy max-md:text-lg">
              Bayar per listing
            </h2>
            <p className="mt-1 text-sm text-slate-500">Untuk yang jarang terbang, tanpa langganan.</p>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <PlanCard kind="boost" compact onBuy={() => start('boost')} />
              <PlanCard kind="nff_single" compact onBuy={() => start('nff_single')} />
              <PlanCard kind="nff_block" compact onBuy={() => start('nff_block')} />
            </div>
          </section>
          <p className="mx-auto mt-6 max-w-2xl text-center text-xs text-slate-500">
            Checkout saat ini simulasi — belum ada pembayaran sungguhan. Paket tidak mengubah{' '}
            <Link to="/syarat" className="underline">
              Syarat & Ketentuan
            </Link>
            .
          </p>
        </>
      ) : (
        <p className="mx-auto mt-10 max-w-xl rounded-2xl bg-slate-100 p-5 text-center text-sm text-slate-600">Paket berbayar belum tersedia. Semua fitur inti bisa dipakai gratis.</p>
      )}

      <PartnerSection />
      {buying && <CheckoutDialog kind={buying} onClose={() => setBuying(null)} />}
    </div>
  );
}

function PlanCard({ kind, onBuy, highlight, compact }: { kind: PlanKind; onBuy: () => void; highlight?: boolean; compact?: boolean }) {
  const p = PLANS[kind];
  const Icon = ICON[kind];
  return (
    <Card className={cn('relative flex flex-col p-6', highlight && 'bg-navy text-white md:ring-2 md:ring-teal-400')}>
      <div className="max-md:flex max-md:items-center max-md:gap-3 md:contents">
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', highlight ? 'bg-white/10 text-teal-300' : 'bg-teal-50 text-teal-700')}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 md:contents">
      <p className={cn('font-bold max-md:text-base md:mt-4', highlight ? 'text-white' : 'text-navy')}>{p.name}</p>
      <p className={cn('num font-extrabold max-md:text-[1.75rem] max-md:font-bold max-md:leading-9 md:mt-1', compact ? 'md:text-2xl' : 'md:text-4xl', highlight ? 'text-white' : 'text-navy')}>
        {formatIdr(p.priceIdr)}
        <span className={cn('ml-1 text-sm font-medium', highlight ? 'text-white/70' : 'text-slate-500')}>{p.unit}</span>
      </p>
      </div>
      </div>
      <p className={cn('mt-1 text-sm max-md:mt-3', highlight ? 'text-white/80' : 'text-slate-500')}>{p.summary}</p>
      <ul className={cn('mt-5 flex-1 space-y-2 text-sm', highlight ? 'text-white/90 [&_svg]:text-teal-300' : 'text-slate-700')}>
        {p.perks.map((x) => (
          <li key={x} className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden /> {x}
          </li>
        ))}
      </ul>
      <Button variant={highlight ? 'accent' : 'default'} className="mt-6" onClick={onBuy}>
        Pilih {p.name}
      </Button>
    </Card>
  );
}

function PartnerSection() {
  const { user } = useMe();
  const [form, setForm] = React.useState({ company: '', contactName: user?.name ?? '', contact: user?.email ?? '', message: '' });
  const send = useMutation({ mutationFn: () => createLeadFn({ data: form }) });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <section id="partner" className="mx-auto mt-14 grid max-w-6xl gap-8 rounded-3xl bg-slate-100 p-6 sm:p-10 lg:grid-cols-2" aria-labelledby="partner-title">
      <div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-teal-700">
          <Handshake className="h-5 w-5" aria-hidden />
        </span>
        <h2 id="partner-title" className="mt-4 text-2xl font-bold text-navy max-md:text-lg sm:text-3xl">
          Kerja sama brand
        </h2>
        <p className="mt-2 text-[15px] text-slate-600">
          <span className="max-md:hidden">Punya produk yang dicari diaspora, toko oleh-oleh, maskapai, atau layanan pengiriman? Ceritakan rencana Anda, kami hubungi kembali.</span>
          <span className="md:hidden">Punya produk atau layanan untuk diaspora? Kami hubungi.</span>
        </p>
      </div>
      {send.isSuccess ? (
        <Card className="flex flex-col items-center justify-center p-8 text-center">
          <Check className="h-10 w-10 text-teal-600" aria-hidden />
          <p className="mt-2 font-bold text-navy">Pengajuan terkirim</p>
          <p className="text-sm text-slate-500">Terima kasih. Kami akan menghubungi Anda.</p>
        </Card>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <Field id="pl-name" label="Nama" required>
            <Input value={form.contactName} onChange={set('contactName')} maxLength={80} />
          </Field>
          <Field id="pl-company" label="Brand / perusahaan" required>
            <Input value={form.company} onChange={set('company')} maxLength={120} />
          </Field>
          <Field id="pl-contact" label="Email atau WhatsApp" required className="sm:col-span-2">
            <Input value={form.contact} onChange={set('contact')} maxLength={120} />
          </Field>
          <Field id="pl-msg" label="Rencana kerja sama" className="sm:col-span-2" error={send.error ? errorMessage(send.error) : undefined}>
            <Textarea value={form.message} onChange={set('message')} maxLength={1500} />
          </Field>
          <Button type="submit" disabled={send.isPending || !form.company.trim() || !form.contactName.trim() || !form.contact.trim()} className="sm:col-span-2 sm:w-fit">
            Ajukan kerja sama
          </Button>
        </form>
      )}
    </section>
  );
}

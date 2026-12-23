import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Circle } from 'lucide-react';
import { toast } from 'sonner';
import { pageTextFn } from '@/backend/admin/functions';
import { acceptTermsFn, setModeFn } from '@/backend/auth/functions';
import { myProfileFn } from '@/backend/profile/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { route } from '@/components/layout/AppLayout';
import { PaymentDetailsForm } from '@/components/profile/PaymentDetailsForm';
import { PhoneVerify } from '@/components/profile/PhoneVerify';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/form';
import { Card } from '@/components/ui/misc';
import { useMe, useRefreshAll } from '@/hooks/useMe';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** Provider onboarding (backlog 1.4, 1.6): confirm WhatsApp, accept the current terms, payment details. */
export const Route = createFileRoute('/become-provider')({
  head: () => ({ meta: [{ title: 'Jadi penyedia · JastipConnect' }] }),
  component: BecomeProvider,
});

function BecomeProvider() {
  const { user, providerGaps, loading } = useMe();
  const signIn = useSignIn();
  const refresh = useRefreshAll();
  const navigate = useNavigate();
  const profile = useQuery({ queryKey: ['my-profile'], queryFn: () => myProfileFn(), enabled: !!user });
  const terms = useQuery({ queryKey: ['text', 'terms'], queryFn: () => pageTextFn({ data: { key: 'terms' } }) });
  const [agree, setAgree] = React.useState(false);
  const accept = useMutation({
    mutationFn: async () => unwrap(await acceptTermsFn()),
    onSuccess: () => void refresh(),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const start = useMutation({
    mutationFn: async () => unwrap(await setModeFn({ data: { mode: 'provider' } })),
    onSuccess: async () => {
      await refresh();
      navigate({ to: route('/trips/new') });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (loading) return <div className="container py-12" />;
  if (!user)
    return (
      <div className="container max-w-lg py-12">
        <Card className="p-6">
          <h1 className="text-2xl font-bold text-navy">Jadi penyedia</h1>
          <p className="mt-2 text-slate-600">Masuk dulu untuk mulai memasang trip.</p>
          <Button className="mt-4" onClick={() => signIn({ next: '/become-provider' })}>
            Masuk
          </Button>
        </Card>
      </div>
    );

  const done = { phone: !providerGaps.includes('phone'), terms: !providerGaps.includes('terms'), payment: !providerGaps.includes('payment') };
  const current = !done.phone ? 'phone' : !done.terms ? 'terms' : !done.payment ? 'payment' : null;
  const p = profile.data;

  return (
    <div className="container max-w-2xl py-8 sm:py-12">
      <h1 className="text-[2rem] font-bold leading-tight text-navy max-md:text-[1.75rem]">Jadi penyedia</h1>
      <p className="mt-2 text-slate-600 max-md:text-base">
        <span className="max-md:hidden">Tiga langkah sebelum memasang trip. Data ini tidak tampil di halaman publik.</span>
        <span className="md:hidden">3 langkah. Data ini privat.</span>
      </p>

      <ol className="mt-8 space-y-4">
        <Step n={1} title="Konfirmasi nomor WhatsApp" done={done.phone} active={current === 'phone'} summary={done.phone ? p?.phone : undefined}>
          <PhoneVerify initialPhone={p?.phone} onVerified={() => void refresh()} />
        </Step>

        <Step n={2} title="Setujui syarat terbaru" done={done.terms} active={current === 'terms'} summary={done.terms ? `Versi ${user.termsVersion} disetujui` : undefined}>
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Syarat & Ketentuan versi {terms.data?.version ?? '…'}.{' '}
              <Link to="/syarat" target="_blank" className="font-semibold text-teal-700 underline">
                Baca syarat
              </Link>
            </p>
            <Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)} label="Saya sudah membaca dan menyetujui Syarat & Ketentuan serta Kebijakan Privasi." />
            <Button onClick={() => accept.mutate()} disabled={!agree || accept.isPending}>
              Setujui
            </Button>
          </div>
        </Step>

        <Step
          n={3}
          title="Rekening pembayaran"
          done={done.payment}
          active={current === 'payment'}
          summary={done.payment && p?.paymentDetails ? `${p.paymentDetails.bankName} •••• ${p.paymentDetails.accountNumber.slice(-4)}` : undefined}
        >
          <p className="mb-3 text-sm text-slate-600">Klien membayar langsung ke rekening ini. Rekening hanya tampil ke klien pada request yang sudah Anda terima.</p>
          <PaymentDetailsForm delayHours={p?.paymentDetailDelayHours ?? 24} isChange={false} onSaved={() => void Promise.all([refresh(), profile.refetch()])} />
        </Step>
      </ol>

      {!current && (
        <Card className="mt-8 flex flex-col items-start gap-3 p-6">
          <p className="flex items-center gap-2 font-bold text-navy">
            <CheckCircle2 className="h-5 w-5 text-teal-600" aria-hidden /> Profil penyedia lengkap
          </p>
          <p className="text-sm text-slate-600">Anda sudah bisa memasang trip. Rekening bisa diubah di halaman Profil.</p>
          <Button variant="accent" onClick={() => start.mutate()} disabled={start.isPending}>
            Buat trip
          </Button>
        </Card>
      )}
    </div>
  );
}

function Step({ n, title, done, active, summary, children }: { n: number; title: string; done: boolean; active: boolean; summary?: string | null; children: React.ReactNode }) {
  return (
    <li>
      <Card className={cn('p-5', active && 'md:ring-2 md:ring-teal-400')}>
        <div className="flex items-center gap-3">
          {done ? <CheckCircle2 className="h-6 w-6 shrink-0 text-teal-600" aria-label="Selesai" /> : <Circle className="h-6 w-6 shrink-0 text-slate-300" aria-label="Belum" />}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Langkah {n}</p>
            <h2 className="font-bold text-navy max-md:text-lg max-md:leading-6">{title}</h2>
            {done && summary && <p className="text-sm text-slate-500">{summary}</p>}
          </div>
        </div>
        {active && <div className="mt-4">{children}</div>}
      </Card>
    </li>
  );
}

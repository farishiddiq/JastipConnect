import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  applyPaymentToOpenOrdersFn,
  confirmEmailChangeFn,
  deleteAccountFn,
  myProfileFn,
  requestEmailChangeFn,
  updateProfileFn,
} from '@/backend/profile/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { formatDate, formatDateTime } from '@/components/layout/format';
import { PhoneVerifiedLabel } from '@/components/profile/Labels';
import { PaymentDetailsForm } from '@/components/profile/PaymentDetailsForm';
import { PhoneVerify } from '@/components/profile/PhoneVerify';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/misc';
import { useMe, useRefreshAll } from '@/hooks/useMe';
import { errorMessage, unwrap } from '@/lib/errors';
import { fileToWebpDataUrl } from '@/lib/image';
import { initials } from '@/lib/utils';

/** Profile and account settings (backlog 4.7, 4.10). `emailToken` comes from the link that confirms a new email. */
export const Route = createFileRoute('/profile')({
  validateSearch: z.object({ emailToken: z.string().max(200).optional().catch(undefined) }),
  head: () => ({ meta: [{ title: 'Profil · JastipConnect' }, { name: 'referrer', content: 'no-referrer' }] }),
  component: ProfilePage,
});

const PROFILE_KEY = ['my-profile'];

function ProfilePage() {
  const { emailToken } = Route.useSearch();
  const { user, loading } = useMe();
  const signIn = useSignIn();
  const profile = useQuery({ queryKey: PROFILE_KEY, queryFn: () => myProfileFn(), enabled: !!user });

  return (
    <div className="container max-w-2xl space-y-5 py-8 lg:max-w-5xl">
      <h1 className="text-[1.75rem] font-bold leading-tight text-navy sm:text-3xl">Profil</h1>
      {emailToken && <ConfirmEmail token={emailToken} />}
      {loading ? null : !user ? (
        <Card className="p-6">
          <p className="text-slate-600">Masuk untuk melihat profil Anda.</p>
          <Button className="mt-4" onClick={() => signIn({ next: '/profile' })}>
            Masuk
          </Button>
        </Card>
      ) : profile.data ? (
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start">
          <div className="max-lg:contents lg:space-y-5">
            <ProfileForm p={profile.data} />
            <div className="max-lg:order-last">
              <DeleteAccount />
            </div>
          </div>
          <div className="max-lg:contents lg:space-y-5">
            <Contact p={profile.data} />
            <Payment p={profile.data} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

type P = Awaited<ReturnType<typeof myProfileFn>>;

function Section({ title, children, description }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-lg font-bold text-navy">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function ConfirmEmail({ token }: { token: string }) {
  const refresh = useRefreshAll();
  const navigate = useNavigate();
  const confirm = useMutation({
    mutationFn: async () => unwrap(await confirmEmailChangeFn({ data: { token } })),
    onSuccess: async () => {
      await refresh();
      toast.success('Email diperbarui.');
      navigate({ to: '/profile', search: {}, replace: true });
    },
  });
  return (
    <Card className="p-5 ring-2 ring-teal-400">
      <h2 className="font-bold text-navy">Konfirmasi email baru</h2>
      <p className="mt-1 text-sm text-slate-600">Tekan tombol di bawah untuk memakai alamat ini sebagai email akun Anda.</p>
      {confirm.error && <p className="mt-2 text-sm font-medium text-red-600" role="alert">{errorMessage(confirm.error)}</p>}
      <Button className="mt-3" onClick={() => confirm.mutate()} disabled={confirm.isPending}>
        Konfirmasi email
      </Button>
    </Card>
  );
}

function ProfileForm({ p }: { p: P }) {
  const qc = useQueryClient();
  const refresh = useRefreshAll();
  const [form, setForm] = React.useState({ name: p.name, city: p.city ?? '', bio: p.bio ?? '' });
  const [avatar, setAvatar] = React.useState<string | null | undefined>(undefined);
  const save = useMutation({
    mutationFn: async () => unwrap(await updateProfileFn({ data: { ...form, avatar } })),
    onSuccess: async () => {
      setAvatar(undefined);
      await qc.invalidateQueries({ queryKey: PROFILE_KEY });
      await refresh();
      toast.success('Profil disimpan.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const shown = avatar === undefined ? p.avatarUrl : avatar;
  return (
    <Section title="Data diri" description={<><span className="max-md:hidden">Nama, kota, bio dan foto tampil di profil publik Anda.</span>
<span className="md:hidden">Tampil di profil publik.</span></>}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="flex items-center gap-4">
          {shown ? (
            <img src={shown} alt="" className="h-16 w-16 rounded-full object-cover" />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-100 text-lg font-bold text-teal-800">{initials(form.name || p.name)}</span>
          )}
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer text-sm font-semibold text-teal-700 hover:underline">
              Ganti foto
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    setAvatar(await fileToWebpDataUrl(f, 1280));
                  } catch {
                    toast.error('Foto tidak bisa dibaca.');
                  }
                }}
              />
            </label>
            {shown && (
              <button type="button" className="text-sm text-slate-500 hover:underline" onClick={() => setAvatar(null)}>
                Hapus foto
              </button>
            )}
          </div>
        </div>
        <Field id="pf-name" label="Nama" required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} />
        </Field>
        <Field id="pf-city" label="Kota">
          <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={60} />
        </Field>
        <Field id="pf-bio" label="Bio" hint="Maks. 500 karakter.">
          <Textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} maxLength={500} />
        </Field>
        <Button type="submit" disabled={save.isPending} className="sm:w-fit">
          Simpan profil
        </Button>
      </form>
    </Section>
  );
}

function Contact({ p }: { p: P }) {
  const qc = useQueryClient();
  const refresh = useRefreshAll();
  const [email, setEmail] = React.useState('');
  const [phoneOpen, setPhoneOpen] = React.useState(false);
  const change = useMutation({
    mutationFn: async () => unwrap(await requestEmailChangeFn({ data: { email } })),
    onSuccess: async () => {
      setEmail('');
      await qc.invalidateQueries({ queryKey: PROFILE_KEY });
      toast.success('Link konfirmasi dikirim ke email baru.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Section title="Kontak" description={<><span className="max-md:hidden">Tidak tampil di halaman publik. Dipakai untuk masuk dan notifikasi order.</span>
<span className="md:hidden">Privat. Untuk masuk dan notifikasi.</span></>}>
      <div className="space-y-5">
        <div>
          <p className="text-sm text-slate-500">Email</p>
          <p className="font-semibold text-navy">{p.email ?? '-'}</p>
          {p.pendingEmail && (
            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-amber-800">
              <Clock className="h-4 w-4" aria-hidden /> Menunggu konfirmasi: {p.pendingEmail}. Buka link di email itu.
            </p>
          )}
          <form
            className="mt-3 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              change.mutate();
            }}
          >
            <label htmlFor="pf-email" className="sr-only">
              Email baru
            </label>
            <Input id="pf-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email baru" autoComplete="email" />
            <Button type="submit" variant="outline" disabled={!email.trim() || change.isPending}>
              Ganti email
            </Button>
          </form>
        </div>
        <div>
          <p className="text-sm text-slate-500">Nomor WhatsApp</p>
          <p className="flex flex-wrap items-center gap-2 font-semibold text-navy">
            {p.phone ?? '-'} {p.phoneVerified && <PhoneVerifiedLabel />}
          </p>
          {phoneOpen ? (
            <div className="mt-3">
              <PhoneVerify
                onVerified={async () => {
                  setPhoneOpen(false);
                  await qc.invalidateQueries({ queryKey: PROFILE_KEY });
                  await refresh();
                }}
              />
            </div>
          ) : (
            <Button variant="outline" size="sm" className="mt-2" onClick={() => setPhoneOpen(true)}>
              {p.phone ? 'Ganti nomor' : 'Tambah nomor'}
            </Button>
          )}
        </div>
      </div>
    </Section>
  );
}

function Payment({ p }: { p: P }) {
  const qc = useQueryClient();
  const refresh = useRefreshAll();
  const [editing, setEditing] = React.useState(false);
  const apply = useMutation({
    mutationFn: async () => unwrap(await applyPaymentToOpenOrdersFn()),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: PROFILE_KEY });
      toast.success(`${r.updated} order berjalan kini memakai rekening terbaru.`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const pd = p.paymentDetails;
  const pending = p.pendingPaymentDetails;
  return (
    <Section
      title="Rekening pembayaran"
      description={
        <>
          <span className="max-md:hidden">
            Klien membayar langsung ke rekening ini; JastipConnect tidak memegang uang. Perubahan berlaku untuk order baru {p.paymentDetailDelayHours} jam setelah disimpan.
          </span>
          <span className="md:hidden">Klien transfer langsung ke sini. Perubahan berlaku untuk order baru setelah {p.paymentDetailDelayHours} jam.</span>
        </>
      }
    >
      {pd ? (
        <div className="rounded-xl bg-slate-50 p-4 text-sm">
          <p className="flex items-center gap-1.5 font-semibold text-navy">
            <CheckCircle2 className="h-4 w-4 text-teal-600" aria-hidden /> Berlaku sekarang
          </p>
          <p className="mt-1 text-navy">
            {pd.bankName} · {pd.accountNumber} · a.n. {pd.accountName}
          </p>
          <p className="text-xs text-slate-500">Sejak {formatDate(pd.effectiveAt)}</p>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          Belum ada rekening.{' '}
          <Link to="/become-provider" className="font-semibold text-teal-700 underline">
            Lengkapi profil penyedia
          </Link>
        </p>
      )}
      {pending && (
        <div className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
          <p className="flex items-center gap-1.5 font-semibold">
            <Clock className="h-4 w-4" aria-hidden /> Perubahan menunggu
          </p>
          <p className="mt-1">
            {pending.bankName} · {pending.accountNumber} · a.n. {pending.accountName}
          </p>
          <p className="text-xs">Berlaku untuk order baru mulai {formatDateTime(pending.effectiveAt)}.</p>
        </div>
      )}
      {!pending && pd && p.ordersOnOldDetails > 0 && (
        <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm">
          <p className="text-navy">{p.ordersOnOldDetails} order berjalan masih menampilkan rekening lama.</p>
          <ConfirmButton
            size="sm"
            className="mt-2"
            disabled={apply.isPending}
            title="Terapkan ke order berjalan?"
            description="Semua order yang sedang berjalan menampilkan rekening terbaru, dan klien diberi tahu."
            confirmLabel="Ya, terapkan"
            onConfirm={() => apply.mutate()}
          >
            Terapkan ke order berjalan
          </ConfirmButton>
        </div>
      )}
      {pd &&
        (editing ? (
          <div className="mt-4">
            <PaymentDetailsForm
              delayHours={p.paymentDetailDelayHours}
              isChange
              onSaved={async () => {
                setEditing(false);
                await qc.invalidateQueries({ queryKey: PROFILE_KEY });
                await refresh();
              }}
            />
          </div>
        ) : (
          <Button variant="outline" size="sm" className="mt-4" onClick={() => setEditing(true)}>
            Ubah rekening
          </Button>
        ))}
    </Section>
  );
}

function DeleteAccount() {
  const refresh = useRefreshAll();
  const navigate = useNavigate();
  const [word, setWord] = React.useState('');
  const del = useMutation({
    mutationFn: async () => unwrap(await deleteAccountFn({ data: { confirm: 'HAPUS' } })),
    onSuccess: async () => {
      await refresh();
      toast.success('Akun Anda sudah dihapus.');
      navigate({ to: '/' });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Section
      title="Hapus akun"
      description={<><span className="max-md:hidden">Data pribadi Anda (nama, email, nomor, bio, foto, kota, rekening) dihapus. Catatan order tetap ada tanpa data pribadi Anda untuk pihak lain. Tidak bisa dibatalkan.</span>
<span className="md:hidden">Data pribadi dihapus permanen. Catatan order tetap ada tanpa identitas.</span></>}
    >
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          del.mutate();
        }}
      >
        <label htmlFor="del-word" className="sr-only">
          Ketik HAPUS
        </label>
        <Input id="del-word" value={word} onChange={(e) => setWord(e.target.value)} placeholder='Ketik "HAPUS"' autoComplete="off" />
        <Button type="submit" variant="destructive" disabled={word !== 'HAPUS' || del.isPending}>
          Hapus akun
        </Button>
      </form>
    </Section>
  );
}

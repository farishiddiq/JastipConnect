import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { Mail, Phone } from 'lucide-react';
import { requestSignInFn } from '@/backend/auth/functions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Checkbox, Field, Input } from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { errorMessage } from '@/lib/errors';

/**
 * Sign-in by magic link (backlog 1.1, 1.5). `askContact` is the request flow: it also asks a name and a phone
 * number for the provider, and accepts the terms, so the account is ready when the link is opened. `draft` is the
 * request being written: it travels with the link and is restored on any device (src/lib/draft.ts).
 */
export type SignInOptions = { title?: string; reason?: string; next?: string; draft?: unknown; askContact?: boolean };

const Ctx = React.createContext<(opts?: SignInOptions) => void>(() => {});
export const useSignIn = () => React.useContext(Ctx);

export function SignInProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = React.useState<SignInOptions | null>(null);
  const open = React.useCallback((o: SignInOptions = {}) => setOpts(o), []);
  return (
    <Ctx.Provider value={open}>
      {children}
      <Dialog open={!!opts} onOpenChange={(o) => !o && setOpts(null)}>
        <DialogContent>{opts && <SignInForm opts={opts} onClose={() => setOpts(null)} />}</DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

function SignInForm({ opts, onClose }: { opts: SignInOptions; onClose: () => void }) {
  const { demoMode } = useMe();
  const [channel, setChannel] = React.useState<'email' | 'phone'>('email');
  const [target, setTarget] = React.useState('');
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [terms, setTerms] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (opts.askContact && !terms) return setError('Setujui syarat dan kebijakan privasi dulu.');
    setBusy(true);
    try {
      const next = opts.next ?? window.location.pathname + window.location.search;
      const signup = opts.askContact
        ? { name, phone: channel === 'phone' ? undefined : phone || undefined, acceptTerms: true as const }
        : undefined;
      await requestSignInFn({ data: { channel, target, next, draft: opts.draft, signup } as never });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Cek {channel === 'email' ? 'email' : 'WhatsApp'} Anda</DialogTitle>
          <DialogDescription>
            Kami mengirim link masuk ke <b>{target}</b>. Link berlaku 20 menit dan hanya bisa dipakai sekali.
            {opts.draft ? ' Request Anda tersimpan dan akan terbuka lagi setelah masuk.' : ''}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {demoMode && (
            <Button asChild variant="outline">
              <Link to="/dev/outbox" onClick={onClose}>
                Buka kotak keluar (situs uji)
              </Link>
            </Button>
          )}
          <Button onClick={onClose}>Tutup</Button>
        </DialogFooter>
      </>
    );

  return (
    <form onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{opts.title ?? 'Masuk atau daftar'}</DialogTitle>
        <DialogDescription>{opts.reason ?? (
            <>
              <span className="max-md:hidden">Tanpa kata sandi: kami kirim link masuk ke email atau WhatsApp Anda.</span>
              <span className="md:hidden">Link masuk dikirim ke email atau WhatsApp. Tanpa sandi.</span>
            </>
          )}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <div className="grid grid-cols-2 gap-2 max-md:gap-1 max-md:rounded-xl max-md:bg-slate-100 max-md:p-1" role="radiogroup" aria-label="Kirim link lewat">
          {(['email', 'phone'] as const).map((c) => (
            <Button
              key={c}
              type="button"
              variant={channel === c ? 'default' : 'outline'}
              role="radio"
              aria-checked={channel === c}
              onClick={() => setChannel(c)}
              className={channel === c ? 'max-md:bg-navy max-md:text-white max-md:hover:bg-navy' : 'max-md:border-0 max-md:bg-transparent max-md:text-slate-600 max-md:shadow-none max-md:hover:bg-transparent'}
            >
              {c === 'email' ? <Mail /> : <Phone />} {c === 'email' ? 'Email' : 'WhatsApp'}
            </Button>
          ))}
        </div>
        <Field id="signin-target" label={channel === 'email' ? 'Email' : 'Nomor WhatsApp'} required>
          <Input
            id="signin-target"
            type={channel === 'email' ? 'email' : 'tel'}
            autoComplete={channel === 'email' ? 'email' : 'tel'}
            placeholder={channel === 'email' ? 'nama@email.com' : '+62 812 3456 7890'}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            required
          />
        </Field>
        {opts.askContact && (
          <>
            <Field id="signin-name" label="Nama" required>
              <Input id="signin-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
            </Field>
            {channel === 'email' && (
              <Field id="signin-phone" label="Nomor WhatsApp" hint="Untuk dihubungi penyedia." required>
                <Input id="signin-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </Field>
            )}
            <Checkbox
              id="signin-terms"
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              label={
                <>
                  Saya setuju dengan{' '}
                  <Link to="/syarat" target="_blank" className="font-semibold underline">
                    syarat
                  </Link>{' '}
                  dan{' '}
                  <Link to="/privasi" target="_blank" className="font-semibold underline">
                    kebijakan privasi
                  </Link>
                  .
                </>
              }
            />
          </>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="submit" disabled={busy}>
          {busy ? 'Mengirim…' : 'Kirim link masuk'}
        </Button>
      </DialogFooter>
    </form>
  );
}

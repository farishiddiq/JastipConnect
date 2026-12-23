import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { z } from 'zod';
import { completeSignInFn, inspectLinkFn } from '@/backend/auth/functions';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/form';
import { Card } from '@/components/ui/misc';
import { useRefreshAll } from '@/hooks/useMe';
import { storeRequestDraft } from '@/lib/draft';
import { errorMessage } from '@/lib/errors';

/**
 * Where a magic link lands. Signing in takes a tap on "Lanjut masuk" (a POST), so email scanners that open links
 * do not use them up. New accounts give their name and accept the terms here, unless they did before the link.
 */
export const Route = createFileRoute('/auth')({
  validateSearch: z.object({ token: z.string().max(200).catch('') }),
  head: () => ({ meta: [{ title: 'Masuk · JastipConnect' }, { name: 'robots', content: 'noindex' }, { name: 'referrer', content: 'no-referrer' }] }),
  component: AuthPage,
});

function AuthPage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const refresh = useRefreshAll();
  const link = useQuery({ queryKey: ['link', token], queryFn: () => inspectLinkFn({ data: { token } }), enabled: !!token, retry: false });
  const [name, setName] = React.useState('');
  const [terms, setTerms] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const signup = link.data?.valid && link.data.needsSignup ? { name, acceptTerms: true as const } : undefined;
      if (signup && !terms) throw new Error('Setujui syarat dan kebijakan privasi dulu.');
      const r = await completeSignInFn({ data: { token, signup } });
      if (!r.ok) throw new Error(r.error);
      storeRequestDraft(r.draft);
      await refresh();
      navigate({ href: r.next, replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container max-w-md py-12 max-md:flex max-md:min-h-[calc(100dvh-8.25rem)] max-md:flex-col max-md:justify-center max-md:py-6">
      <Card className="p-6">
        {link.isLoading ? (
          <p>Memeriksa link…</p>
        ) : !link.data?.valid ? (
          <>
            <span className="mx-auto mb-5 mt-2 flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-teal-50 text-teal-700 md:hidden" aria-hidden>
              <Clock className="h-9 w-9" />
            </span>
            <h1 className="text-xl font-extrabold max-md:text-center max-md:text-[1.75rem] max-md:font-bold max-md:leading-9">Link tidak berlaku</h1>
            <p className="mt-2 text-slate-600 max-md:text-center max-md:text-base">Link sudah kedaluwarsa atau sudah dipakai. Minta link masuk yang baru.</p>
            <Button asChild className="mt-4 max-md:mb-2 max-md:mt-6 max-md:w-full">
              <Link to="/">Ke beranda</Link>
            </Button>
          </>
        ) : (
          <form onSubmit={go} className="space-y-4">
            <h1 className="text-xl font-extrabold">{link.data.needsSignup ? 'Buat akun' : 'Lanjut masuk'}</h1>
            {link.data.needsSignup && (
              <>
                <Field id="auth-name" label="Nama" required>
                  <Input id="auth-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
                </Field>
                <Checkbox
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
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Masuk…' : 'Lanjut masuk'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

import * as React from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { signOutFn } from '@/backend/auth/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { DemoSwitcher } from '@/components/layout/DemoSwitcher';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import { useMe, useRefreshAll } from '@/hooks/useMe';

/**
 * Foundation shell. The workstreams replace the header with the ported Klien/Provider header (legacy AppLayout).
 * The footer links are required by the backlog: terms and privacy (1.3), safety guide (2.5).
 */
export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, demoMode } = useMe();
  const signIn = useSignIn();
  const refresh = useRefreshAll();
  const router = useRouter();

  async function signOut() {
    await signOutFn();
    await refresh();
    router.navigate({ to: '/' });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-white/90 backdrop-blur">
        <div className="container flex h-16 items-center justify-between gap-3">
          <Link to="/" aria-label="JastipConnect beranda">
            <Logo />
          </Link>
          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden text-sm font-semibold sm:inline">{user.name}</span>
              <Button variant="outline" size="sm" onClick={signOut}>
                Keluar
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={() => signIn()}>
              Masuk
            </Button>
          )}
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-white">
        <div className="container flex flex-wrap items-center gap-x-5 gap-y-2 py-6 text-sm text-slate-600">
          <Link to="/syarat">Syarat</Link>
          <Link to="/privasi">Privasi</Link>
          <Link to="/safety">Panduan aman</Link>
          {demoMode && <DemoSwitcher />}
          <span className="ml-auto">© JastipConnect</span>
        </div>
      </footer>
    </div>
  );
}

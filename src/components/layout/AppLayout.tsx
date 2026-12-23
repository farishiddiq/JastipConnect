import * as React from 'react';
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Bookmark, Compass, Home, Inbox, LayoutDashboard, LayoutList, List, ListOrdered, LogIn, LogOut, Package, PlusCircle, ShieldCheck, User as UserIcon, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { pageTextFn } from '@/backend/admin/functions';
import { acceptTermsFn, setModeFn, signOutFn } from '@/backend/auth/functions';
import { markNotificationsReadFn, myNotificationsFn } from '@/backend/profile/functions';
import { catalogFn } from '@/backend/trips/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { DemoSwitcher } from '@/components/layout/DemoSwitcher';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useMe, useRefreshAll } from '@/hooks/useMe';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn, initials } from '@/lib/utils';
import { formatRelative } from './format';

/**
 * Pages owned by the other workstreams (explore, trips, orders). Typed once their route files are merged; until
 * then the path is passed through as a plain string.
 */
export const route = (path: string) => path as '/';

const FOOTER_PAGES = ['/', '/harga', '/safety', '/syarat', '/privasi', '/profile', '/admin'];

/**
 * Phones only: the footer shows on the landing, info, profile and admin pages; pages with one task (an
 * order, a trip being edited, a Bagasi trip with its request bar, admin) go without the tab bar. Everything the
 * desktop header and footer link to stays reachable: guests get the footer everywhere, members have the links in the
 * account menu.
 */
export function usePhoneChrome() {
  const { user, loading } = useMe();
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/(.)\/$/, '$1') });
  const bareTrip = useRouterState({
    select: (s) => {
      const d = s.matches.find((m) => m.routeId === '/t/$code')?.loaderData as { trip: { kind: string }; mine: boolean } | null | undefined;
      return !!d && (d.mine || d.trip.kind === 'bagasi');
    },
  });
  const task = /^\/orders\/./.test(path) || /^\/trips\/./.test(path) || path === '/admin' || bareTrip;
  return { tabBar: !task || (path === '/trips/new' && !user), footer: FOOTER_PAGES.includes(path) || (!user && !loading), bar: bareTrip };
}

/** The app shell, ported from the demo header: Klien/Provider switch, bell, account menu; footer links (1.3, 2.5). */
export function AppLayout({ children }: { children: React.ReactNode }) {
  const chrome = usePhoneChrome();
  return (
    <div className={cn('flex min-h-dvh flex-col bg-background', chrome.tabBar && 'max-md:pb-[calc(4.75rem+env(safe-area-inset-bottom))]')}>
      <a href="#main" className="sr-only z-[60] rounded-lg bg-navy px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Lewati ke konten utama
      </a>
      <Header />
      <TermsPrompt />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer className={cn(!chrome.footer && 'max-md:hidden', chrome.bar && 'max-md:pb-24')} />
      {chrome.tabBar && <TabBar />}
    </div>
  );
}

/** Phone navigation: five icons at the bottom, as in the 2.0 design. Hidden from md up, where the header has the links. */
function TabBar() {
  const { user } = useMe();
  const signIn = useSignIn();
  type Tab = { to?: string; label: string; icon: LucideIcon; exact?: boolean };
  const tabs: Tab[] =
    user?.mode === 'provider'
      ? [
          { to: '/trips', label: 'Trip saya', icon: List },
          { to: '/orders', label: 'Request', icon: Inbox },
          { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/profile', label: 'Profil', icon: UserIcon },
        ]
      : user
        ? [
            { to: '/', label: 'Beranda', icon: Home, exact: true },
            { to: '/explore', label: 'Jelajahi', icon: Compass },
            { to: '/orders', label: 'Order', icon: Package },
            { to: '/saved', label: 'Tersimpan', icon: Bookmark },
            { to: '/profile', label: 'Profil', icon: UserIcon },
          ]
        : [
            { to: '/', label: 'Beranda', icon: Home, exact: true },
            { to: '/explore', label: 'Jelajahi', icon: Compass },
            { label: 'Masuk', icon: LogIn },
          ];
  const base = 'flex flex-1 flex-col items-center gap-1 pt-2 text-[11px] leading-4 text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 [&_svg]:size-6';
  return (
    <nav aria-label="Menu bawah" className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4.75rem+env(safe-area-inset-bottom))] border-t border-border bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.map((t) =>
        t.to ? (
          <Link key={t.label} to={route(t.to)} activeOptions={{ exact: !!t.exact }} className={base} activeProps={{ className: '!text-teal-700 font-bold' }}>
            <t.icon aria-hidden />
            {t.label}
          </Link>
        ) : (
          <button key={t.label} type="button" onClick={() => signIn()} className={base}>
            <t.icon aria-hidden />
            {t.label}
          </button>
        ),
      )}
    </nav>
  );
}

function Header() {
  const { user } = useMe();
  const pro = !!user && user.mode === 'provider';
  const nav = pro
    ? [
        { to: '/trips', label: 'Trip saya', icon: LayoutList },
        { to: '/orders', label: 'Request', icon: Inbox },
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      ]
    : [
        { to: '/explore', label: 'Jelajahi', icon: Compass },
        ...(user
          ? [
              { to: '/orders', label: 'Order', icon: Package },
              { to: '/saved', label: 'Tersimpan', icon: Bookmark },
            ]
          : []),
      ];
  return (
    <header
      className={cn('sticky top-0 z-40 border-b', pro ? 'border-navy-600 bg-navy text-white' : 'border-border/70 bg-white/90 backdrop-blur')}
      data-mode={pro ? 'provider' : 'client'}
    >
      <div className="container flex h-14 items-center gap-2 md:h-16 lg:gap-6">
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500" aria-label="JastipConnect beranda">
          <Logo light={pro} />
          {pro && <span className="hidden rounded-md bg-teal-500 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-deep sm:inline md:max-lg:hidden">Provider</span>}
        </Link>
        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={route(n.to)}
              className={cn(
                'flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500',
                pro ? 'text-white/70 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-navy',
              )}
              activeProps={{ className: pro ? '!bg-white/10 !text-white [&_svg]:text-teal-400' : '!bg-teal-50 !text-teal-700' }}
            >
              <n.icon className="h-[18px] w-[18px] max-lg:hidden" aria-hidden />
              {n.label}
            </Link>
          ))}
          {!user && (
            <Link
              to="/"
              hash="cara-kerja"
              activeOptions={{ includeHash: true }}
              activeProps={{ className: '!bg-teal-50 !text-teal-700' }}
              className="flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <ListOrdered className="h-[18px] w-[18px] max-lg:hidden" aria-hidden />
              Cara kerja
            </Link>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          {user && <ModeToggle className="hidden sm:flex" dark={pro} />}
          <NotificationBell dark={pro} />
          <UserMenu dark={pro} />
        </div>
      </div>
    </header>
  );
}

/** Klien / Provider switch. Provider mode only for a ready provider; otherwise it leads to /become-provider. */
export function ModeToggle({ className, dark }: { className?: string; dark?: boolean }) {
  const { user, providerGaps } = useMe();
  const refresh = useRefreshAll();
  const navigate = useNavigate();
  const set = useMutation({
    mutationFn: async (mode: 'client' | 'provider') => unwrap(await setModeFn({ data: { mode } })),
    onSuccess: async (_r, mode) => {
      // Go first: refreshing shows the new menu, and a click on it must not be overridden by this navigation.
      await navigate({ to: route(mode === 'provider' ? '/trips' : '/') });
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!user) return null;
  const pick = (m: 'client' | 'provider') => {
    if (m === user.mode) return;
    if (m === 'provider' && providerGaps.length) return void navigate({ to: '/become-provider' });
    set.mutate(m);
  };
  return (
    <div role="radiogroup" aria-label="Mode akun" className={cn('flex rounded-xl p-1 text-[13px] font-semibold', dark ? 'bg-white/10' : 'bg-slate-100', className)}>
      {(['client', 'provider'] as const).map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={user.mode === m}
          disabled={set.isPending}
          onClick={() => pick(m)}
          className={cn(
            'h-8 rounded-lg px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500',
            user.mode === m
              ? dark
                ? 'bg-teal-500 text-deep shadow-sm'
                : 'bg-white text-navy shadow-sm'
              : dark
                ? 'text-white/70 hover:text-white'
                : 'text-slate-500 hover:text-navy',
          )}
        >
          {m === 'client' ? 'Klien' : 'Provider'}
        </button>
      ))}
    </div>
  );
}

function NotificationBell({ dark }: { dark?: boolean }) {
  const { user } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => myNotificationsFn(), enabled: !!user, refetchInterval: 60_000 });
  const mark = useMutation({
    mutationFn: async (ids?: string[]) => unwrap(await markNotificationsReadFn({ data: { ids } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  if (!user) return null;
  const unread = q.data?.unread ?? 0;
  const list = q.data?.list ?? [];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={cn('relative', dark && 'text-white hover:bg-white/10')} aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ''}`}>
          <Bell className="!size-5" />
          {unread > 0 && (
            <span className="absolute right-2 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread}</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={16} className="w-[min(360px,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="font-bold text-navy">Notifikasi</span>
          {unread > 0 && (
            <button type="button" onClick={() => mark.mutate(undefined)} className="-my-2 min-h-9 text-xs font-semibold text-teal-700 hover:underline">
              Tandai semua dibaca
            </button>
          )}
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-1.5 max-md:px-4 max-md:py-0">
          {list.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Belum ada notifikasi.</p>
          ) : (
            list.map((n) => (
              <DropdownMenuItem
                key={n.id}
                onSelect={() => {
                  if (!n.readAt) mark.mutate([n.id]);
                  if (n.link?.startsWith('/')) navigate({ to: route(n.link) });
                }}
                className="items-start py-2.5 max-md:-mx-1 max-md:rounded-none max-md:border-b max-md:border-border max-md:px-1 max-md:py-3 max-md:last:border-0"
              >
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-teal-500')} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-navy">{n.title}</span>
                  {n.body && <span className="line-clamp-2 block whitespace-pre-line text-[13px] font-normal text-slate-500">{n.body}</span>}
                  <span className="mt-0.5 block text-[11px] font-normal text-slate-400">{formatRelative(n.createdAt)}</span>
                </span>
              </DropdownMenuItem>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The footer links, for the account menu on phones. */
const INFO_LINKS = [
  { to: '/safety', label: 'Panduan aman' },
  { to: '/harga', label: 'Harga' },
  { to: '/syarat', label: 'Syarat' },
  { to: '/privasi', label: 'Privasi' },
] as const;

function UserMenu({ dark }: { dark?: boolean }) {
  const { user } = useMe();
  const { tabBar } = usePhoneChrome();
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => catalogFn() });
  const signIn = useSignIn();
  const refresh = useRefreshAll();
  const router = useRouter();
  const navigate = useNavigate();
  if (!user) {
    return (
      <>
        {/* The tab bar already has Masuk on phones, so the header offers the other thing a guest can do. */}
        <Button asChild variant={tabBar ? 'outline' : 'ghost'} size="sm" className={cn('h-10 md:border-0 md:bg-transparent', !tabBar && 'max-md:hidden')}>
          <Link to="/trips/new">
            <PlusCircle /> Pasang trip
          </Link>
        </Button>
        <Button variant="outline" size="sm" className={cn('h-10', tabBar && 'max-md:hidden')} onClick={() => signIn()}>
          <LogIn /> Masuk
        </Button>
      </>
    );
  }
  async function signOut() {
    await signOutFn();
    await refresh();
    toast('Anda sudah keluar.');
    router.navigate({ to: '/' });
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn('flex h-11 items-center gap-2 rounded-xl px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 sm:pr-2', dark ? 'hover:bg-white/10' : 'hover:bg-slate-100')}
          aria-label={`Menu akun ${user.name}`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-800">{initials(user.name)}</span>
          <span className={cn('hidden max-w-[120px] truncate text-sm font-semibold xl:block', dark ? 'text-white' : 'text-navy')}>{user.name.split(' ')[0]}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-md:max-h-[calc(100dvh-5rem)] max-md:overflow-y-auto">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block text-sm font-bold text-navy">{user.name}</span>
          <span className="block text-xs font-medium text-slate-400">{user.mode === 'provider' ? 'Mode provider' : 'Mode klien'}</span>
        </DropdownMenuLabel>
        <div className="px-2 pb-2 sm:hidden">
          <ModeToggle className="[&>button]:flex-1" />
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate({ to: '/profile' })}>
          <UserIcon /> Profil
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate({ to: route('/trips') })}>
          <LayoutList /> Trip saya
        </DropdownMenuItem>
        {user.mode === 'provider' && (
          <DropdownMenuItem onSelect={() => navigate({ to: '/dashboard' })}>
            <LayoutDashboard /> Dashboard
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => navigate({ to: route('/orders') })}>
          <Package /> Order
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate({ to: '/saved' })}>
          <Bookmark /> Tersimpan
        </DropdownMenuItem>
        <DropdownMenuItem className="md:hidden" onSelect={() => navigate({ to: '/explore' })}>
          <Compass /> Jelajahi trip
        </DropdownMenuItem>
        {user.role === 'admin' && (
          <DropdownMenuItem onSelect={() => navigate({ to: '/admin', search: { tab: 'reports' } })}>
            <ShieldCheck /> Admin
          </DropdownMenuItem>
        )}
        <div className="md:hidden">
          <DropdownMenuSeparator />
          <div className="grid grid-cols-2">
            {INFO_LINKS.filter((l) => l.to !== '/harga' || catalog.data?.paidPlansEnabled).map((l) => (
              <DropdownMenuItem key={l.to} className="text-slate-600" onSelect={() => navigate({ to: l.to })}>
                {l.label}
              </DropdownMenuItem>
            ))}
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOut /> Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** When the terms got a new version, a signed-in user whose accepted version is behind is asked to accept again (1.3). */
function TermsPrompt() {
  const { user } = useMe();
  const refresh = useRefreshAll();
  const terms = useQuery({ queryKey: ['text', 'terms'], queryFn: () => pageTextFn({ data: { key: 'terms' } }), enabled: !!user });
  const accept = useMutation({
    mutationFn: async () => unwrap(await acceptTermsFn()),
    onSuccess: async () => {
      await refresh();
      toast.success('Terima kasih. Syarat terbaru sudah disetujui.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!user || !terms.data || (user.termsVersion ?? -1) >= terms.data.version) return null;
  return (
    <div className="border-b border-warn-200 bg-warn-50 text-warn-700" role="status">
      <div className="container flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm">
        <p className="min-w-0 flex-1">
          Syarat & Ketentuan diperbarui (versi {terms.data.version}). Baca dan setujui untuk lanjut memakai fitur penyedia.{' '}
          <Link to="/syarat" className="font-semibold underline underline-offset-2">
            Baca syarat
          </Link>
        </p>
        <Button size="sm" onClick={() => accept.mutate()} disabled={accept.isPending}>
          Saya setuju
        </Button>
      </div>
    </div>
  );
}

function Footer({ className }: { className?: string }) {
  const { demoMode } = useMe();
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => catalogFn() });
  return (
    <footer className={cn('mt-16 border-t border-border bg-white', className)}>
      <div className="container flex flex-col gap-5 py-8 max-md:py-6 sm:flex-row sm:items-center sm:justify-between">
        <Logo />
        <nav aria-label="Tautan footer" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600 [&>*]:flex [&>*]:min-h-9 [&>*]:items-center">
          <Link className="hover:text-teal-700 md:hidden" to="/explore">
            Jelajahi
          </Link>
          <Link className="hover:text-teal-700" to="/syarat">
            Syarat
          </Link>
          <Link className="hover:text-teal-700" to="/privasi">
            Privasi
          </Link>
          <Link className="hover:text-teal-700" to="/safety">
            Panduan aman
          </Link>
          {catalog.data?.paidPlansEnabled && (
            <Link className="hover:text-teal-700" to="/harga">
              Harga
            </Link>
          )}
          {demoMode && <DemoSwitcher />}
        </nav>
      </div>
      <div className="md:container">
        <p className="border-t border-border py-4 text-xs text-slate-500 max-md:px-4 max-md:py-6">
          © {new Date().getFullYear()} JastipConnect<span className="max-md:hidden"> · Marketplace jastip untuk diaspora</span>
        </p>
      </div>
    </footer>
  );
}

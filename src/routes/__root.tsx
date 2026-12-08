import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import appCss from '../styles/index.css?url';
import fontCss from '@fontsource-variable/manrope/index.css?url';
import { AppLayout } from '@/components/layout/AppLayout';
import { SignInProvider } from '@/components/auth/SignIn';
import { catalogFn } from '@/backend/trips/functions';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#F8FAFC' },
      { title: 'JastipConnect: Jastip Bagasi dan Barang untuk Diaspora' },
      { name: 'description', content: 'Titip barang lewat bagasi sesama diaspora Indonesia, atau pesan barang dari Saudi dan Indonesia.' },
      { property: 'og:site_name', content: 'JastipConnect' },
      { property: 'og:type', content: 'website' },
    ],
    links: [
      { rel: 'stylesheet', href: fontCss },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
  }),
  // The catalog (categories, editable texts, public settings) is read by the header, footer and most pages. Loading
  // it here sends it with the page, so the server and the browser render the same thing on the first paint.
  loader: () => catalogFn(),
  staleTime: 5 * 60_000,
  shellComponent: RootShell,
  component: RootComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const catalog = Route.useLoaderData();
  if (!queryClient.getQueryData(['catalog'])) queryClient.setQueryData(['catalog'], catalog);
  return (
    <QueryClientProvider client={queryClient}>
      <SignInProvider>
        <AppLayout>
          <Outlet />
        </AppLayout>
        <Toaster position="top-center" richColors closeButton offset={72} />
      </SignInProvider>
    </QueryClientProvider>
  );
}

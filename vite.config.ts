import { defineConfig, type Plugin } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { nitro } from 'nitro/vite';
import viteReact from '@vitejs/plugin-react';

/**
 * Dev only: nitro's dev server treats any request with `Sec-Fetch-Dest: image|video` as a static file, so
 * <img src="/media/<id>"> got a 404 while the same URL opened directly worked. Hand those to the app instead.
 * The built server (`npm start`) is not affected.
 */
const mediaInDev: Plugin = {
  name: 'jastip-media-in-dev',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url?.startsWith('/media/')) delete req.headers['sec-fetch-dest'];
      next();
    });
  },
};

/** Vercel sets VERCEL=1 while it builds (docs/deploy.md). */
const onVercel = !!process.env.VERCEL;

export default defineConfig({
  // Read by src/lib/domain/uploads.ts.
  define: { __VIDEO_MAX_MB__: onVercel ? '2.5' : '4' },
  server: { port: 5173 },
  resolve: { tsconfigPaths: true },
  plugins: [
    mediaInDev,
    tanstackStart(),
    // A plain Node server in .output/ (`npm start`), the same way Ioudora runs on its VPS; on Vercel, a function in
    // .vercel/output, run in Singapore: close to the users, and where its database should be too.
    nitro(onVercel ? { preset: 'vercel', vercel: { functions: { regions: ['sin1'] } } } : { preset: 'node-server' }),
    viteReact(),
  ],
  // The end-to-end server runs on its own database; keep its pre-bundled deps apart from `npm run dev`.
  cacheDir: process.env.DATABASE_URL?.includes('jastipconnect_e2e') ? 'node_modules/.vite-e2e' : undefined,
});

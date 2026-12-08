import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { nitro } from 'nitro/vite';
import viteReact from '@vitejs/plugin-react';

export default defineConfig({
  server: { port: 5173 },
  resolve: { tsconfigPaths: true },
  plugins: [
    // Dev only: nitro's dev server hands any request with `sec-fetch-dest: image|video` to Vite's static files, so
    // <img src="/media/<id>"> would 404 there. Pictures come from the app's /media route, so drop that hint first.
    {
      name: 'media-through-app',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url?.startsWith('/media/')) delete req.headers['sec-fetch-dest'];
          next();
        });
      },
    },
    tanstackStart(),
    // Builds a plain Node server in .output/ (`npm start`), the same way Ioudora runs on its VPS.
    nitro({ preset: 'node-server' }),
    viteReact(),
  ],
  // The end-to-end server runs on its own database; keep its pre-bundled deps apart from `npm run dev`.
  cacheDir: process.env.DATABASE_URL?.includes('jastipconnect_e2e') ? 'node_modules/.vite-e2e' : undefined,
});

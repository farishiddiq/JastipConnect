import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { nitro } from 'nitro/vite';
import viteReact from '@vitejs/plugin-react';

export default defineConfig({
  server: { port: 5173 },
  resolve: { tsconfigPaths: true },
  plugins: [
    tanstackStart(),
    // Builds a plain Node server in .output/ (`npm start`), the same way Ioudora runs on its VPS.
    nitro({ preset: 'node-server' }),
    viteReact(),
  ],
  // The end-to-end server runs on its own database; keep its pre-bundled deps apart from `npm run dev`.
  cacheDir: process.env.DATABASE_URL?.includes('jastipconnect_e2e') ? 'node_modules/.vite-e2e' : undefined,
});

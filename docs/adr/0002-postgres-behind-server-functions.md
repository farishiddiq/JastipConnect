# Postgres behind TanStack Start server functions (as in Ioudora)

The demo kept everything in localStorage. Go-live (backlog 1.1) needs shared data and server-side checks, so
JastipConnect now follows the Ioudora stack: TanStack Start (React, file routes in `src/routes`), PostgreSQL through
Drizzle (`src/backend/db/schema.ts`, migrations in `drizzle/`), Vitest with PGlite, Playwright, a Node server built by
nitro (`npm run build`, `npm start`).

- Plain Postgres, set up with pgAdmin like Ioudora; not Supabase. The browser never holds a connection string.
- Server code lives in `src/backend`. Server functions import server modules inside their handlers, so nothing
  server-side is bundled to the browser.
- Writes go through `userAction` (`src/backend/action.ts`): gate, rate limit, one transaction, emails after commit.
- Pages render on the server, which also gives each trip its own WhatsApp preview card (backlog 4.3).
- Pictures are stored in Postgres (small WebP); a file store can replace this later behind `src/backend/media.ts`.
- The demo app was kept in `legacy/` while the workstreams ported its screens, then deleted; it ends at commit `9482a4b`.

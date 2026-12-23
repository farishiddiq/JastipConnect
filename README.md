# JastipConnect

A jastip marketplace for the Indonesian diaspora. Two kinds of trip:

- **Jastip Bagasi**: a traveler sells spare luggage by the kg. Buyers request kg; the provider weighs at drop-off.
- **Jastip Barang**: a traveler posts items they can buy (ahead of the trip, or snapped in the shop); buyers request them.

The app records orders and payments but never holds money. The product is defined by the
[go-live backlog](docs/backlog-go-live-set.pdf) and the Day 0 flows for [Bagasi](docs/flows/bagasi_day0_flow.png)
and [Barang](docs/flows/barang_day0_flow.png). Words are defined in [GLOSSARY.md](GLOSSARY.md); the plan is
[docs/go-live-plan.md](docs/go-live-plan.md); decisions are in [docs/adr](docs/adr).

## Stack

TanStack Start (React, TypeScript, file routes in `src/routes/`), Tailwind, PostgreSQL through Drizzle, Vitest with
PGlite, Playwright. Every read and write goes through a server function (`src/backend/`); the browser never holds a
database connection ([ADR 0002](docs/adr/0002-postgres-behind-server-functions.md)). Security rules:
[ADR 0001](docs/adr/0001-secure-by-design.md).

## Running it locally

Needs Node 20.12+ and PostgreSQL.

1. Create an empty database (pgAdmin) and copy `.env.example` to `.env` with its URL.
2. `npm install`
3. `npm run db:migrate`, then `npm run db:seed` (demo data; resets the database)
4. `npm run dev` → http://localhost:5173

With `DEMO_MODE=true`, the footer has **Akun demo** (switch to a seeded account) and **Kotak keluar** (the emails and
WhatsApp messages that would have been sent, including magic links).

### Local test site

The production build with the demo tools on, on its own database (`jastipconnect_test`), at http://localhost:3001:
`npm run test-site:db` (create, migrate and seed; run again to reseed), `npm run build`, then `npm run test-site`.

## Checking your work

| Command | What it does |
| --- | --- |
| `npm run check` | Typecheck and unit tests (PGlite, no database needed). Run before committing. |
| `npm run test:e2e` | Recreates `jastipconnect_e2e` on your local Postgres and runs the Playwright specs at phone and desktop size. |

## Changing the database

Edit `src/backend/db/schema.ts`, then `npm run db:generate -- --name <what>` and `npm run db:migrate`.

## Deploying

`npm run build` produces a Node server in `.output/` (`npm start`). The live site runs without `DEMO_MODE`, over
HTTPS only, with SMTP and Twilio configured; see `docs/deploy.md`.

The test site at https://jastip-connect.vercel.app deploys from `main` through Vercel (`npm run vercel-build`); see
"Test site on Vercel" in `docs/deploy.md`.

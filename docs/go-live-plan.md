# Go-live plan

Sources: [backlog](backlog-go-live-set.pdf) (Pak Saleh), [Bagasi Day 0 flow](flows/bagasi_day0_flow.png),
[Barang Day 0 flow](flows/barang_day0_flow.png). Decisions: [docs/adr](adr). Words: [GLOSSARY.md](../GLOSSARY.md).

## Principles

- **The flows are the product.** Every screen follows one row of a flow diagram. Bagasi: Post → Discover → Request →
  Confirm → Handover → Pay → Deliver. Barang: Browse → Request → Confirm → Buy → Pay → Ship → Deliver.
- **KISS.** One primary action per screen, plain Indonesian, no screen that a flow step does not need. Port the look of
  the old demo (commit `9482a4b`: Tailwind tokens, components) but not its complexity: drop dead code, duplicate pages and demo copy.
- **Secure by design** ([ADR 0001](adr/0001-secure-by-design.md)). The server decides; pages read views; every action
  has an access test.
- **Kept features** ([ADR 0005](adr/0005-demo-features-kept.md)) are ported, not dropped.

## Done in the foundation (do not rebuild)

| Area | Where |
| --- | --- |
| Schema for everything, incl. kept features | `src/backend/db/schema.ts`, `drizzle/0000_init.sql` |
| Sign-in: magic link by email or phone, phone code, terms version, sessions, sign-out | `src/backend/auth/*`, `src/routes/auth.tsx`, `src/components/auth/SignIn.tsx` |
| Actions, access, views, input, rate limits, settings, texts, audit, usage events, notifications + email, media, monitoring, jobs | `src/backend/*.ts` |
| Trip service: create, edit, publish (provider gate, free limit, paid slot), close, complete, items | `src/backend/trips/service.ts`, `functions.ts` |
| Order engine: request (holds, kg, accepted categories, new-buyer limit), accept (price, fee), decline, cancel + approval, one-tap advance, ship all, handover with log, bought with photos, amount due, proof, paid, ratings both ways, chat, expiry | `src/backend/orders/service.ts`, `functions.ts`, tests |
| Domain rules shared with screens | `src/lib/domain/*` (order steps, kg left, categories, settings, texts, plans) |
| Demo mode, switcher, reset, outbox | `src/backend/demo`, `src/components/layout/DemoSwitcher.tsx`, `src/routes/dev/outbox.tsx` |
| Shell placeholder | `src/components/layout/AppLayout.tsx`, `src/routes/index.tsx` |

## Workstreams

Each runs in its own git worktree off `go-live`. Ownership keeps merges clean: change files outside your list only
when unavoidable, and say so in your report.

### A · Bagasi and the shared order screens

Backlog 2.1, 2.3, 2.4 (trip form side), 3.1–3.4, 4.2, 4.3, 4.5, 4.8, 4.12 (both kinds), plus kept: provider dashboard,
Excel (.xlsx) export, PNG trip card, view counts.

- Landing and browse (`/`, `/explore`), listing page at the clean link `/t/$code` with server-rendered OG tags
  (image, title, route, date, price/kg, kg left) and the Share button (copy + WhatsApp), provider profile `/p/$id`.
- Trip create/edit wizard (both kinds share it; Barang items are B's): route, dates, deadline ≤ departure, kg, price,
  currency, accepted categories, prohibited-items acknowledgement, payment timing.
- Bagasi request form (kg, contents from accepted categories only, recipient), sign-up-at-request via
  `useSignIn({ askContact: true, draft })` and `takeRequestDraft()`, three-step how-it-works text next to the button.
- Order page `/orders/$id` for both kinds: timeline, status, kg declared/actual, amount due, payment card (proof
  upload, provider bank details, guidance texts), chat, cancel, rating. Leave a slot for B's Barang panel.
- Request inbox `/orders`, order sheet `/trips/$id/sheet`: one row per order, one-tap next status, inline tracking and
  notes, WhatsApp button, totals (kg accepted, kg left, count), filter by status, ship-all, Excel export.
- Playwright end-to-end tests: the full Bagasi flow and the full Barang flow (with B's screens once merged), and two
  buyers on the last kg against real Postgres (`npm run test:e2e`).

Owns: `src/routes/{index,explore}.tsx`, `src/routes/t.*`, `src/routes/p.*`, `src/routes/orders*`, `src/routes/trips*`,
`src/components/{trips,orders,listing}/**`, `e2e/**`, `playwright.config.ts`.

### B · Barang

Backlog 2.2, 4.4, the Barang rows of 3.2 and the flow's Buy step, plus kept: item stock and sold counts, item videos.

- Item posting: Way A (several items in one sitting, ahead of the trip) and Way B (camera opens directly with
  `capture="environment"`, photo + price + post in seconds). Category and subcategory (from the `categories` setting,
  never fixed in screens), country bought (Saudi Arabia / Indonesia), optional quantity. Edit and remove items;
  existing items without a category show as "Lainnya" until edited.
- The Barang section of the trip page (all items on one page), the Barang request form (item, quantity, notes,
  recipient; "a request, not a reservation" text), customs warning on Makanan, Rempah and Elektronik items.
- On the order page slot: accept with final price and fee, "Sudah dibeli" with item photo and receipt photo,
  the buyer sees both as proof.
- Image helper: shrink to WebP in the browser before upload (`src/lib/image.ts`), used by every photo input.
- Admin editor for the category list (setting `categories`).

Owns: `src/components/barang/**`, `src/lib/image.ts`, `src/routes/trips.$id.items*`, item server functions if any
beyond `trips/functions.ts` (`src/backend/items/**`).

### C · Platform, trust and the kept extras

Backlog 1.2–1.7 screens, 2.4/2.5 texts, 3.5 (email templates check), 4.6, 4.7, 4.9 message, 4.10, 4.11 labels, 4.13,
plus kept: paid plans + pricing + checkout (simulated) + purchases, boosted ranking, ticket verification, partnership
leads, revenue dashboard, trust score, providers rating clients UI, saved listings, Klien/Provider header, full demo seed.

- Header and footer ported from the old demo: Klien/Provider switch, bell (notifications), account menu.
- Provider onboarding `/become-provider`: phone code, terms, payment details (bank, account name, number).
- Profile `/profile`: edit name, city, bio, contact; payment details with the 24 h lock, alerts to email and phone,
  log, "apply to open orders" confirm; delete account (blocked while orders are open; personal data removed).
- Texts: `/syarat`, `/privasi`, `/safety` render the editable texts; admin editor for texts and settings. Draft
  Indonesian wording for every key in `src/lib/domain/texts.ts` that meets the backlog bullets, marked for Pak Saleh.
- Reports and moderation: report dialog on listing, profile, order (rate limited, exact thanks text), admin email per
  report, `/admin`: reports, remove listing, block user (signed out at once, cannot sign in or post), ticket reviews,
  leads, revenue, usage numbers (per day, per trip, providers with a first and second trip).
- Paid plans (`paidPlansEnabled`): pricing page, simulated checkout writing `purchases`, boost, slots, Pro, Promoted.
  Pro includes `/statistik` (`src/backend/plans/stats.ts`): views, requests, answers and payments of the own trips.
- Saved listings, trust score, "New" label (fewer than 3 completed orders), "Phone verified" label.
- Full demo seed port (`src/data/seed.ts` at commit `9482a4b` → `src/backend/db/seed.ts`), `.env.example`, `docs/deploy.md`
  (VPS like Ioudora, HTTPS only, SPF/DKIM, Twilio, ALERT_EMAIL), access tests for every server function C adds.

Owns: `src/components/layout/**`, `src/components/{profile,admin,plans,legal,report}/**`, `src/routes/{admin,profile,
become-provider,syarat,privasi,safety,harga,saved}*`, `src/backend/{admin,profile,plans,reports,usage}/**`,
`src/backend/db/seed.ts`, `docs/deploy.md`.

## Rules for every workstream

- Read `AGENTS.md` first. Run `npm run check` before each commit; commit on your worktree branch only.
- Schema: avoid changes. If one is unavoidable, change `schema.ts`, run `npm run db:generate -- --name <ws>_<what>`,
  and say so in your report; the merge regenerates one migration.
- Server: new server functions go through `userAction`/`requireUser` and `views.ts`; add an access test for each.
- Screens: Indonesian, mobile first, KISS. Read every user-facing wording that the backlog says is editable from
  `catalogFn()` texts, never hard-coded.

## Open conflicts for Pak Saleh

1. Paid plans checkout takes payment in the app (simulated QRIS, VA, card), while backlog 4.1 says the app never
   processes money. Kept behind `paidPlansEnabled` (off) until a payment route is chosen.
2. Ticket verification has the admin check trips, while backlog 1.3 says the app does not check listings. Kept as an
   optional badge; the terms must say it is not a guarantee.
3. Item stock: kept, but a Barang request is never a reservation (4.4); stock only caps what can be accepted.
4. Australia corridor: backlog 2.2 lists Saudi Arabia and Indonesia only as countries bought; AU stays in the schema.

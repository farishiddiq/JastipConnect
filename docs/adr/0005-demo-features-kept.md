# Features from the demo are kept

On 2026-12-08 Pak Saleh decided to keep every demo feature that is outside the go-live backlog and the Day 0 flows
(paid plans and checkout, boosted ranking, ticket verification, partnership leads, revenue dashboard, trust score,
providers rating clients, saved listings, PNG trip card, CSV export, Klien/Provider mode, provider dashboard, item
videos, view counts, item stock, landing animation). They are ported to the new backend.

The flows say "Free on Day 0, paid features start from Day 1", and backlog 4.1 says the app never processes money.
So paid plans sit behind the `paidPlansEnabled` setting (off by default) and their checkout stays a simulation until
a payment provider is chosen. Open conflicts are listed in docs/go-live-plan.md.

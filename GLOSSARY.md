# Glossary

| Word | Meaning |
| --- | --- |
| Provider (penyedia, jastiper) | A traveler who offers luggage space (Bagasi) or buys items for others (Barang). Needs a verified phone, accepted terms and payment details before publishing. |
| Buyer (klien) | Someone who sends a request on a trip. |
| Trip | What a provider publishes. Status: draft → open (Open for orders) → closed or completed. The public page is the listing, at `/t/<code>`. |
| Jastip Bagasi | A trip that sells kg of luggage: total kg, price per kg, accepted categories, drop-off deadline. |
| Jastip Barang | A trip with a page of items the provider can buy; deadline is the last order day. |
| Item | A Barang product: photo, title, price, optional quantity, category, subcategory, country bought. |
| Request / Order | A buyer's request on a trip, and the same record through delivery. Bagasi steps: requested, accepted, dropped_off, weighed, shipped, delivered. Barang: requested, accepted, bought, shipped, delivered. Also declined, cancelled, expired. |
| Hold | Kg a pending Bagasi request keeps for `holdHours` (24). Then the request expires. |
| Kg left | Total kg − accepted kg − held kg. |
| Handover | Bagasi drop-off and weighing: actual kg, optional photo; sets the amount due. |
| Amount due, payment status | Recorded only: the app never processes or holds money. Unpaid or Paid; the buyer may upload proof. |
| Payment details | A provider's bank, account name and number. Shown to a buyer only on their accepted order. Changes apply after `paymentDetailDelayHours`. |
| Order sheet | A provider's table of every order on one trip. |
| Texts | Wording the product owner edits (terms, safety guide, warnings), versioned. |
| Settings | Numbers the product owner edits (hold hours, limits, categories). |
| Statistics | Numbers on a provider's own trips and orders at `/statistik`, for Jastiper Pro. Views are counted without who viewed; the provider's own visits do not count. |
| Test site | The same app with `DEMO_MODE=true`: demo accounts, seed, reset, outbox. |

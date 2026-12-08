# Secure by design: the server decides, the browser only asks

Every rule that protects a person or their money is enforced on the server, never only in the browser.

- **Access**: a row is reached only through `src/backend/access.ts` (`ownTrip`, `lockTrip`, `orderFor`, `requireParty`).
  A row the user may not see answers "not found" (404), so ids cannot be probed.
- **What leaves the server**: pages read through `src/backend/views.ts`. Public views never carry a phone, email,
  address or bank details. Bank details reach a buyer only on their own accepted order (backlog 1.4).
- **Input**: every server function declares a zod schema from `src/backend/input.ts`. Pictures are PNG, JPEG or WebP
  data URLs with a size cap (never SVG); videos MP4 or WebM. Return paths after sign-in are same-site only.
- **Sessions**: random token in an httpOnly, SameSite=Lax, Secure cookie; only its SHA-256 is stored. Blocked and
  deleted accounts resolve to no user. Magic links and phone codes are hashed, single-use and short-lived.
- **Rate limits** per user and per IP (`src/backend/rateLimit.ts`), numbers in settings.
- **Transactions and locks**: an action runs in one transaction; anything that counts kg locks the trip row first,
  then the order, so two buyers cannot take the same last kg and actions cannot deadlock.
- **Errors**: a refusal carries a safe message; anything else is reported (`monitoring.ts`) and the browser sees a
  generic message (`src/start.ts`).
- **Headers**: CSP, X-Frame-Options DENY, nosniff, strict referrer, HSTS in production. Server functions are
  same-origin only (CSRF middleware). Text from users and from the product owner is rendered as text, never HTML.
- **Secrets** live in the environment (`.env.example`), never in code. Demo tools exist only with `DEMO_MODE=true`.
- **Tests**: every server action has a test that a stranger, and the wrong party, is refused.

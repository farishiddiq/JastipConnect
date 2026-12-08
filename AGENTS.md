## Working in this repo

- Read [README.md](README.md), [GLOSSARY.md](GLOSSARY.md), [docs/go-live-plan.md](docs/go-live-plan.md) and
  [docs/adr](docs/adr) first. The backlog and the Day 0 flow diagrams are in `docs/`.
- `main` is the go-live app (the old localStorage demo ends at commit `9482a4b`). Work on a branch off `main` and merge
  back when `npm run check` and `npm run test:e2e` pass. Never rewrite pushed history.
- Before committing run `npm run check` (typecheck and tests).
- Every server function that changes data runs through `userAction` (`src/backend/action.ts`). Throw `UserError` for
  a rule a user broke; never open another transaction inside. Read rows through `src/backend/access.ts`, return them
  through `src/backend/views.ts`.
- Every server action gets a test that a stranger and the wrong party are refused (`src/backend/testing/db.ts`).
- Server functions import server modules inside their handler (`await import(...)`), never at the top.
- Wording the backlog calls editable comes from texts (`src/lib/domain/texts.ts`, `catalogFn`), never fixed in screens.
  Categories come from the `categories` setting.
- Write files with backslashes in them with an editor tool, not a shell heredoc (Git Bash eats `\`).
- Schema change: edit `src/backend/db/schema.ts`, then `npm run db:generate -- --name <what>` and `npm run db:migrate`.
- To see a screen: `npm run dev` (needs `.env`, see `.env.example`), seed with `npm run db:seed`, switch accounts with
  "Akun demo" in the footer (DEMO_MODE only), read sent links at `/dev/outbox`.

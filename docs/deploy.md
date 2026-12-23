# Deploying JastipConnect

The live site and the test site run the same build on a VPS, like Ioudora: Node behind nginx, Postgres on the same
machine (or a managed one), HTTPS only. Backlog 1.2, 1.7, 3.5; ADR 0002, 0004.

## 1. The server

- Ubuntu LTS, Node 20.12+ (`nvm` or NodeSource), PostgreSQL 16, nginx, certbot.
- A system user `jastip` owns `/srv/jastipconnect` (live) and `/srv/jastipconnect-test` (test site).
- Firewall: only 22, 80 and 443 open. Postgres listens on localhost only.

## 2. Databases

One database per site, never shared:

```sql
create role jastip login password '…';
create database jastipconnect owner jastip;        -- live
create database jastipconnect_test owner jastip;   -- test site
```

## 3. Environment

Copy `.env.example` to `.env` in each site folder (mode 600, owned by `jastip`). Every secret lives here, never in git.

| Variable | Live | Test site |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://jastip:…@localhost:5432/jastipconnect` | `…/jastipconnect_test` |
| `APP_URL` | `https://jastipconnect.id` (the real domain) | `https://test.jastipconnect.id` |
| `DEMO_MODE` | unset | `true` |
| `TRUST_PROXY` | `true` (nginx sets X-Forwarded-For) | `true` |
| `NODE_ENV` | `production` | `production` |
| `PORT` | `3000` | `3001` |
| `SMTP_URL`, `MAIL_FROM` | required | optional (without it, mail goes to the outbox at `/dev/outbox`) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | required | optional |
| `ALERT_EMAIL` | required | recommended |

On the live site a missing SMTP or Twilio setting makes sending fail loudly (src/backend/messaging/send.ts); it
never falls back to the outbox, so a magic link is never silently lost.

## 4. Build, migrate, start

```sh
cd /srv/jastipconnect
git fetch && git checkout <release tag>
npm ci
npm run build                 # Node server in .output/
npm run db:migrate            # applies drizzle/ migrations
npm start                     # node .output/server/index.mjs
```

Run it as a systemd service so it restarts on failure and on boot:

```ini
# /etc/systemd/system/jastipconnect.service
[Service]
User=jastip
WorkingDirectory=/srv/jastipconnect
EnvironmentFile=/srv/jastipconnect/.env
ExecStart=/usr/bin/node .output/server/index.mjs
Restart=always

[Install]
WantedBy=multi-user.target
```

The test site is the same with its own folder, `.env`, port and service name. After a deploy there, `npm run db:seed`
loads the demo data (it refuses to run without `DEMO_MODE=true` in production). Never seed the live database.

## 5. nginx and HTTPS only

```nginx
server {
  listen 80;
  server_name jastipconnect.id;
  return 301 https://$host$request_uri;
}
server {
  listen 443 ssl http2;
  server_name jastipconnect.id;
  ssl_certificate     /etc/letsencrypt/live/jastipconnect.id/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/jastipconnect.id/privkey.pem;
  client_max_body_size 8m;   # item videos are capped at 4 MB, pictures at 400 KB
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;   # overwrite, so clients cannot spoof it
    proxy_set_header X-Forwarded-Proto https;
  }
}
```

`certbot --nginx -d jastipconnect.id` issues and renews the certificate. The app sends HSTS in production and its
session cookie is `Secure`, so it only works over HTTPS. `TRUST_PROXY=true` is only safe because nginx overwrites
X-Forwarded-For; rate limits per IP depend on it.

## 6. Email that does not land in spam (backlog 3.5)

`MAIL_FROM` is e.g. `JastipConnect <no-reply@jastipconnect.id>`. Use an SMTP provider that signs with DKIM for your
domain (Postmark, Amazon SES, Mailgun, Brevo, or Google Workspace). At the DNS host of the domain in `MAIL_FROM`:

| Record | Name | Value (example; take the exact values from the provider) |
| --- | --- | --- |
| SPF (TXT) | `@` | `v=spf1 include:<provider's SPF domain> -all` (one SPF record only; merge includes) |
| DKIM (TXT or CNAME) | `<selector>._domainkey` | the public key or CNAME the provider gives |
| DMARC (TXT) | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:dmarc@jastipconnect.id` (start with `p=none` for two weeks, read the reports, then tighten) |

Check with mail-tester.com or by sending to a Gmail address and reading "Show original" (SPF, DKIM and DMARC all
PASS). Order emails are plain text with one link to the order page.

## 7. WhatsApp and SMS (Twilio)

Phone magic links, phone codes and payment-detail alerts go through Twilio (`TWILIO_FROM`):

- WhatsApp: in the Twilio console, register a WhatsApp sender (a WhatsApp Business profile on a number you own;
  Meta reviews the display name). Until approved, the sandbox `whatsapp:+14155238886` works only for numbers that
  joined it. Business-initiated messages need approved templates; create templates for the sign-in link, the code
  and the payment-detail alert, matching the texts in src/backend/auth/login.ts and src/backend/profile/service.ts.
- SMS: alternatively set `TWILIO_FROM` to a Twilio phone number (`+1…`). Indonesia and Saudi Arabia may require a
  registered alphanumeric sender ID; check Twilio's country guidelines.
- Cost: every message is charged. Twilio's WhatsApp fee plus Meta's per-conversation price for Indonesia and Saudi
  Arabia is in the order of a few US cents per message (authentication category); SMS to Indonesia costs more,
  roughly USD 0.30–0.45 per message. Check twilio.com/whatsapp/pricing and twilio.com/sms/pricing before launch and
  set a monthly usage alert in the Twilio console. Rate limits (`rateLimits` setting) cap abuse.

## 8. Monitoring

Set `ALERT_EMAIL`. Every unexpected server error is logged (`journalctl -u jastipconnect`) and the first of each kind
in 15 minutes is emailed there (src/backend/monitoring.ts). Add an uptime check (e.g. UptimeRobot) on the home page
and on `/syarat` that alerts the same address.

## 9. Backups

- Nightly `pg_dump -Fc jastipconnect > /var/backups/jastip/$(date +%F).dump` from cron, kept 14 days, and copied off
  the server (object storage or another machine). Pictures live in the database, so this covers them.
- Test a restore once a month into a scratch database: `pg_restore -d jastip_restore_test <file>`.
- The test site needs no backup: the Reset button reseeds it.

## 10. Release checklist

1. `npm run check` and `npm run test:e2e` pass on the release commit.
2. Deploy to the test site, click through both Day 0 flows.
3. Deploy live: build, migrate, restart the service, open the site over HTTPS, request a magic link to yourself.
4. The live site shows no "Akun demo" in the footer and `/dev/outbox` answers "not found".

## Test site on Vercel

https://jastip-connect.vercel.app deploys every push to `main`. `vercel.json` runs `npm run vercel-build`, which builds
with nitro's Vercel preset, applies the migrations and, if the database has no users and `DEMO_MODE` is `true`, loads
the demo data. It never reseeds a database that has users. Preview deployments only build; they do not migrate.

Set up once, in the Vercel project:

1. Storage → create a Neon Postgres database in Singapore (the app runs in `sin1`) and connect it to **Production**.
   This sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. Keep it out of Preview, so branches never touch this data.
2. Settings → Environment Variables, Production: `DEMO_MODE` = `true`. `APP_URL` is only needed for a custom domain.
3. Redeploy.

Anyone can sign in to the demo accounts there, so never put real data on it. Differences from our own server:

- No timer between requests: expired requests are closed when the next visitor arrives (src/backend/jobs.ts), so the
  buyer's notice can be late. Kg left is always right.
- Item videos are capped at 2.5 MB, because Vercel refuses requests over 4.5 MB (src/lib/domain/uploads.ts).
- `ALERT_EMAIL` is best effort: an instance may be paused before the email goes out. Read errors in Vercel's logs.

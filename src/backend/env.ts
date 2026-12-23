/** The site's own address on Vercel, when APP_URL is not set. */
const vercelUrl = () => process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;

/**
 * Environment settings (backlog 1.7: secrets live in the environment, never in code). Read on use, so a build
 * needs none of them. See .env.example for the full list.
 */
export const env = {
  /** Public address of the site, used in links in emails and messages. */
  appUrl: () => (process.env.APP_URL || vercelUrl() || 'http://localhost:5173').replace(/\/$/, ''),
  /** The test site: demo accounts, seed data, reset button and the dev outbox. Never on the live site. */
  demoMode: () => process.env.DEMO_MODE === 'true',
  production: () => process.env.NODE_ENV === 'production',
  /** Behind a reverse proxy, read the client IP from X-Forwarded-For. Only set when a proxy you control adds it. */
  trustProxy: () => process.env.TRUST_PROXY === 'true' || env.vercel(),
  /** Running on Vercel, whose proxy always overwrites X-Forwarded-For, and where nothing runs between requests. */
  vercel: () => process.env.VERCEL === '1',
};

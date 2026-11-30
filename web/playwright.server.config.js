import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests against the real Go API and Postgres (SCRUM-75): one path
 * through each feature that only exists with the server — the Tasks tab,
 * comments, bookmarks, putting accidents right, item photos, revisions and
 * working offline. The browser-mode tests stay in playwright.config.js.
 *
 *   createdb punchlist_e2e && psql -d punchlist_e2e -f ../backend/schema.sql
 *   npx playwright test -c playwright.server.config.js
 *
 * The API always listens on :8080, so a development API must be stopped
 * first; the tests never reuse one, because it would be pointed at the
 * development database. Each test signs up its own people and starts its own
 * project, so the database is never reset and the tests never depend on each
 * other's leftovers.
 */
const api = 'http://127.0.0.1:8080';
const url = 'http://127.0.0.1:4176';

export default defineConfig({
  testDir: './e2e-server',
  // One server, and sign-up is rate-limited per address: one test at a time.
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: url,
    // The offline test cuts the connection with setOffline. A service worker
    // would answer from its cache instead, and what it keeps is checked by
    // hand (docs/PROGRESS.md); the queue and the sync are what is tested here.
    serviceWorkers: 'block',
  },
  webServer: [
    {
      command: 'go run .',
      cwd: '../backend',
      url: `${api}/api/health`,
      env: { ...process.env, DATABASE_URL: process.env.E2E_DATABASE_URL ?? 'postgres://postgres:dev@localhost:5432/punchlist_e2e' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4176 --strictPort',
      url,
      env: { ...process.env, API_TARGET: api },
      reuseExistingServer: false,
    },
  ],
});

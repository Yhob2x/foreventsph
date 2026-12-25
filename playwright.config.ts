import { defineConfig, devices } from '@playwright/test'
import { E2E_PORT, E2E_URL, e2eEnv } from './tests/e2e/support/env'

// Browser checks against the real Laravel app (ADR-0007) on its own port and a throwaway SQLite
// database filled with synthetic fixtures (tests/e2e/support/fixtures.php). Assets come from
// `npm run build`, or from `npm run dev` while it runs.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.pw.ts',
  fullyParallel: true,
  // One single-process PHP server answers every test, so more workers only make requests wait for each other.
  // Do not raise this to match the CPU count (8 workers: 31 timeouts on a 24-core machine).
  workers: 2,
  // Twice the defaults: requests wait for each other on that one server, and on a busy computer a page can need more than 5 seconds.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // CI also writes playwright-report/, which the workflow uploads when a test fails, and names each failed test on the run page.
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './tests/e2e/support/global-setup.ts',
  use: {
    baseURL: E2E_URL,
    // Uses the installed Microsoft Edge, so no Playwright browser download is needed.
    channel: 'msedge',
    // Every test starts with an empty browser, so the PWA worker would download about 100 built files again each time.
    serviceWorkers: 'block',
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Edge'], viewport: { width: 1440, height: 900 } } },
    {
      name: 'phone',
      use: {
        ...devices['Desktop Edge'], viewport: { width: 360, height: 800 }, hasTouch: true,
        // Another visitor than desktop: one address may save 5 inquiries an hour, and both projects together save 6.
        extraHTTPHeaders: { 'X-Forwarded-For': '192.0.2.2' },
      },
    },
  ],
  webServer: {
    // PHP's built-in server with Laravel's router, as `php artisan serve` uses, but keeping the env below (see serve.mjs).
    // One process serves everything, so opcache keeps it fast enough for parallel tests.
    command: `node ../tests/e2e/support/serve.mjs 127.0.0.1:${E2E_PORT} ${process.pid}`,
    cwd: 'public',
    env: e2eEnv,
    url: `http://127.0.0.1:${E2E_PORT}/favicon.svg`, // a static file: ready before the database is built
    reuseExistingServer: false,
  },
})

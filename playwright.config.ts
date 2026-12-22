import { defineConfig, devices } from '@playwright/test'
import { E2E_URL, e2eEnv } from './tests/e2e/support/env'

// Browser checks against the real Laravel app (ADR-0007) on its own port and a throwaway SQLite
// database filled with synthetic fixtures (tests/e2e/support/fixtures.php). Assets come from
// `npm run build`, or from `npm run dev` while it runs.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.pw.ts',
  fullyParallel: true,
  reporter: 'list',
  globalSetup: './tests/e2e/support/global-setup.ts',
  use: {
    baseURL: E2E_URL,
    // Uses the installed Microsoft Edge, so no Playwright browser download is needed.
    channel: 'msedge',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Edge'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Desktop Edge'], viewport: { width: 360, height: 800 }, hasTouch: true } },
  ],
  webServer: {
    // PHP's built-in server with Laravel's router, as `php artisan serve` uses, but keeping the env below.
    // One process serves everything, so opcache keeps it fast enough for parallel tests.
    command: 'php -d zend_extension=opcache -d opcache.enable_cli=1 -S 127.0.0.1:8001 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php',
    cwd: 'public',
    env: e2eEnv,
    url: 'http://127.0.0.1:8001/favicon.svg', // a static file: ready before the database is built
    reuseExistingServer: false,
  },
})

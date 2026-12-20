import { defineConfig, devices } from '@playwright/test'

// Phase 1 browser checks (WP-1.12). The API is mocked in the browser (tests/e2e/support/mock-api.ts):
// nothing reaches Laravel or the database. Server-side steps are covered by `php artisan test`.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.pw.ts',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    // Uses the installed Microsoft Edge, so no Playwright browser download is needed.
    channel: 'msedge',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Edge'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Desktop Edge'], viewport: { width: 360, height: 800 }, hasTouch: true } },
  ],
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
})

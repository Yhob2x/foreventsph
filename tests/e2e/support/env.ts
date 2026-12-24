import { fileURLToPath } from 'node:url'

/** The app under test: this Laravel app on its own port, with a throwaway SQLite database. Set E2E_PORT to run two projects at once. */
export const E2E_PORT = process.env.E2E_PORT ?? '8001'
export const E2E_URL = `http://localhost:${E2E_PORT}`
export const ROOT = fileURLToPath(new URL('../../..', import.meta.url))

export const e2eEnv = {
  DB_CONNECTION: 'sqlite',
  DB_DATABASE: `${ROOT}database/${E2E_PORT === '8001' ? '' : `${E2E_PORT}-`}e2e.sqlite`,
  // Adds one option to the SQLite connection above: do not wait for the disk on every write. The database is
  // throwaway, and on a hard disk each write took about 170 ms, which made the tests time out.
  DB_URL: 'sqlite://localhost?synchronous=OFF',
  APP_URL: E2E_URL,
  SANCTUM_STATEFUL_DOMAINS: `localhost:${E2E_PORT}`,
  SESSION_DRIVER: 'database',
  CACHE_STORE: 'array',
  QUEUE_CONNECTION: 'sync',
  MAIL_MAILER: 'array',
  // Lets the phone project send its own visitor address (playwright.config.ts).
  TRUSTED_PROXIES: '127.0.0.1',
}

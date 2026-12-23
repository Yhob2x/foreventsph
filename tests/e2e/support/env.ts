import { fileURLToPath } from 'node:url'

/** The app under test: this Laravel app on its own port, with a throwaway SQLite database. */
export const E2E_URL = 'http://localhost:8001'
export const ROOT = fileURLToPath(new URL('../../..', import.meta.url))

export const e2eEnv = {
  DB_CONNECTION: 'sqlite',
  DB_DATABASE: `${ROOT}database/e2e.sqlite`,
  // Adds one option to the SQLite connection above: do not wait for the disk on every write. The database is
  // throwaway, and on a hard disk each write took about 170 ms, which made the tests time out.
  DB_URL: 'sqlite://localhost?synchronous=OFF',
  APP_URL: E2E_URL,
  SANCTUM_STATEFUL_DOMAINS: 'localhost:8001',
  SESSION_DRIVER: 'database',
  CACHE_STORE: 'array',
  QUEUE_CONNECTION: 'sync',
  MAIL_MAILER: 'array',
}

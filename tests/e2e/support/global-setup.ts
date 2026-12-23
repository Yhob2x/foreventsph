import { execFileSync } from 'node:child_process'
import { E2E_URL, e2eEnv, ROOT } from './env'

/** Rebuilds the browser-test database and hands the signed-in session cookies to the tests. */
export default async function globalSetup() {
  process.env.E2E_SESSIONS = execFileSync('php', ['tests/e2e/support/fixtures.php'], {
    cwd: ROOT,
    env: { ...process.env, ...e2eEnv },
    encoding: 'utf8',
  })
  // The first page compiles the whole framework (5 to 11 s measured), so load it before the tests start their clocks.
  const response = await fetch(E2E_URL)
  if (!response.ok) throw new Error(`The app under test answered ${response.status} on its first page`)
}

import { execFileSync } from 'node:child_process'
import { e2eEnv, ROOT } from './env'

/** Rebuilds the browser-test database and hands the signed-in session cookies to the tests. */
export default function globalSetup() {
  process.env.E2E_SESSIONS = execFileSync('php', ['tests/e2e/support/fixtures.php'], {
    cwd: ROOT,
    env: { ...process.env, ...e2eEnv },
    encoding: 'utf8',
  })
}

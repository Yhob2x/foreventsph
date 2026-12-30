import { expect, test as base, type Page } from '@playwright/test'
import { E2E_URL } from './env'

/** Every browser test also fails when the page tries to load something the Content-Security-Policy blocks (SecurityHeaders). */
export const test = base.extend<{ policyViolations: void }>({
  policyViolations: [async ({ page }, use) => {
    const blocked: string[] = []
    page.on('console', (message) => { if (message.text().includes('Content Security Policy')) blocked.push(message.text()) })
    await use()
    expect(blocked).toEqual([])
  }, { auto: true }],
})

export type Role = 'guest' | 'customer' | 'leaver' | 'suspended' | 'newcomer' | 'supplier' | 'rival' | 'admin' | 'payer' | 'crediter' | 'reviewed' | 'planner' | 'helper' | 'copier' | 'organizer' | 'client' | 'applicant' | 'trier' | 'featurer' | 'pauser'

/** Signs the page in as a fixture user (tests/e2e/support/fixtures.php), or out for 'guest'. */
export async function signIn(page: Page, role: Role) {
  // Leave the current page first, so its late responses cannot set the previous user's cookie again.
  if (page.url() !== 'about:blank') await page.goto('about:blank')
  await page.context().clearCookies()
  if (role === 'guest') return
  const { cookie, sessions } = JSON.parse(process.env.E2E_SESSIONS!) as { cookie: string; sessions: Record<string, string> }
  // Each browser project has its own customers, so parallel runs never share saves or appreciations.
  const key = ['customer', 'leaver', 'suspended', 'newcomer', 'payer', 'crediter', 'reviewed', 'planner', 'helper', 'copier', 'organizer', 'client', 'applicant', 'trier', 'featurer', 'pauser'].includes(role) ? `${role}-${test.info().project.name}` : role
  await page.context().addCookies([{ name: cookie, value: sessions[key], url: E2E_URL, httpOnly: true, sameSite: 'Lax' }])
}

/** Stubs what lives outside the app: fixture photo files, Messenger and Google sign-in. */
export async function stubExternal(page: Page) {
  await page.route('**/storage/suppliers/**', (route) => {
    const n = route.request().url().length
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="100%" height="100%" fill="hsl(${(n * 47) % 360} 35% 70%)"/></svg>` })
  })
  await page.context().route('https://m.me/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Messenger stub</h1>' }))
  await page.route('https://accounts.google.com/**', (route) => route.abort())
}

/** A receipt picture to attach to a payment (WP-4.10): one pixel. */
export const RECEIPT = { name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }

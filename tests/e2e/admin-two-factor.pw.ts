import { createHmac } from 'node:crypto'
import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

/** The 6 digits an authenticator app shows now for this key (RFC 6238). */
function appCode(key: string) {
  const bits = [...key.replace(/\s/g, '')].map((char) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char).toString(2).padStart(5, '0')).join('')
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)))
  const step = Buffer.alloc(8)
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const hash = createHmac('sha1', secret).update(step).digest()
  return String((hash.readUInt32BE(hash[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

test('E2E-23: a super admin sets up the second sign-in step, and the password alone is not enough any more', async ({ page }) => {
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  const enterPassword = async () => {
    await page.getByLabel('Email address').fill(`root-${test.info().project.name}@example.test`)
    await page.getByLabel('Password').fill('password')
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click()
  }
  await stubExternal(page)
  await signIn(page, 'guest')
  await page.goto('/admin/plans')
  await enterPassword()

  // Whatever admin page was asked for, setting it up comes first.
  await expect(page.getByRole('heading', { name: 'Set up the second sign-in step' })).toBeVisible()
  await expect(page).toHaveURL(/\/admin\/two-factor$/)
  await page.goto('/admin/users')
  await expect(page).toHaveURL(/\/admin\/two-factor$/)
  await page.getByRole('button', { name: 'I have the app, continue' }).click()
  const qr = page.getByRole('img', { name: /QR code/ })
  await expect.poll(() => qr.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await fits()
  await page.screenshot({ path: test.info().outputPath('setup.png'), fullPage: true })
  await page.getByLabel('6-digit code').fill(appCode((await page.locator('code').textContent())!))
  await page.getByRole('button', { name: 'Turn on' }).click()

  await expect(page.getByRole('heading', { name: 'Save your recovery codes' })).toBeVisible()
  const recoveryCode = (await page.getByRole('main').getByRole('listitem').first().textContent())!
  await fits()
  await page.screenshot({ path: test.info().outputPath('codes.png'), fullPage: true })
  await page.getByRole('link', { name: 'I saved them, open the admin area' }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/admin\/login/)

  await enterPassword()
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible()
  await page.getByLabel('Code', { exact: true }).fill('000000')
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('That code is not right.')).toBeVisible()
  await fits()
  await page.screenshot({ path: test.info().outputPath('code-step.png'), fullPage: true })
  await page.getByLabel('Code', { exact: true }).fill(recoveryCode)
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.getByRole('navigation', { name: 'Admin' }).or(page.getByRole('button', { name: /Open menu/ })).first()).toBeVisible()
})

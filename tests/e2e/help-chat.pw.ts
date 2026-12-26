import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// E2E-28 (WP-9.15): a visitor asks through Help, an administrator answers, and the visitor reads it in the same browser.
test('E2E-28 a visitor asks for help and gets the answer of an administrator', async ({ page, browser }, { project }) => {
  const email = `visitor-${project.name}@example.test`
  await stubExternal(page)
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('button', { name: 'Help' }).click()
  const help = page.getByRole('dialog', { name: 'Help' })
  await help.getByText('Is it free for customers?').click()
  await expect(help.getByText(/You pay the supplier for their service/)).toBeVisible()
  await help.getByLabel('Your email').fill(email)
  await help.getByLabel('Your question').fill('Synthetic question of the browser test')
  await help.getByRole('button', { name: 'Send message' }).click()
  await expect(help.getByText(/We got your message/)).toBeVisible()

  const context = await browser.newContext(project.use)
  const admin = await context.newPage()
  await stubExternal(admin)
  await signIn(admin, 'admin')
  await admin.goto('/admin/support')
  await admin.getByRole('button', { name: `Open chat with ${email}` }).click()
  await admin.getByLabel('Your answer').fill('Synthetic answer')
  await admin.getByRole('button', { name: 'Send message' }).click()
  await expect(admin.getByText('Nobody is waiting for an answer.')).toBeVisible()
  expect(await admin.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await context.close()

  await page.goto('/about')
  await page.getByRole('contentinfo').getByRole('button', { name: /Help.*1 answer/ }).click()
  await expect(help.getByText('Synthetic answer')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Help', exact: true })).toBeVisible()
})

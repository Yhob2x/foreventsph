import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// E2E-28 (WP-9.15): a visitor asks through Help, an administrator answers, and the visitor reads it in the same browser.
test('E2E-28 a visitor asks for help and gets the answer of an administrator', async ({ page, browser }, { project }) => {
  const email = `visitor-${project.name}@example.test`
  await stubExternal(page)
  await page.goto('/')
  // Home on a phone has the tab bar in place of the footer, so Help is in the menu.
  if (project.name === 'phone') await page.getByRole('button', { name: 'Menu' }).click()
  await (project.name === 'phone' ? page.getByRole('banner') : page.getByRole('contentinfo')).getByRole('button', { name: 'Help' }).click()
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
  await admin.getByRole('row', { name: email }).getByRole('link').click()
  await admin.getByLabel(`Your answer to ${email}`).fill('Synthetic answer')
  await admin.getByRole('button', { name: 'Send reply' }).click()
  await expect(admin.getByText(`Answer sent to ${email}.`)).toBeVisible()
  expect(await admin.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await context.close()

  await page.goto('/about')
  await page.getByRole('contentinfo').getByRole('button', { name: /Help.*1 answer/ }).click()
  await expect(help.getByText('Synthetic answer')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Help', exact: true })).toBeVisible()
})

// E2E-34 (WP-9.34): a link from a page opens its answer in Help, and the search finds others.
test('E2E-34 a help link opens its answer, and the search works', async ({ page }) => {
  await stubExternal(page)
  await page.goto('/sign-in')
  const [help] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: /I have no Google account/ }).click()])
  await expect(help.getByText(/you need a Google account/)).toBeInViewport()
  await help.getByLabel('Search the answers').fill('refund')
  await help.getByText('Can I get a refund?').click()
  await expect(help.getByRole('link', { name: 'Read the Terms' })).toBeVisible()
  await expect(help.getByText('What is an album?')).toBeHidden()
  expect(await help.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

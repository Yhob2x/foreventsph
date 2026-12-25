import { expect, type Page } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// E2E-27 (WP-5.2, WP-5.4, WP-5.5): guides, a service in a town, the market report and opening another town.

const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

test('E2E-27 an administrator writes and publishes a guide that leads a visitor to suppliers', async ({ page }, { project }) => {
  const title = `Test guide ${project.name}`
  await stubExternal(page)
  await signIn(page, 'admin')
  await page.goto('/admin/guides')
  await page.getByRole('button', { name: 'Add guide' }).click()
  const form = page.getByRole('dialog', { name: 'Add guide' })
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Summary').fill('A synthetic guide for the automated browser test.')
  await form.getByLabel('Service').selectOption('photography')
  await form.getByLabel('Town').selectOption('kabankalan-city')
  await form.getByRole('textbox', { name: 'Guide', exact: true }).fill(`## Look at whole albums\n\nThis text only tests the page. It gives no advice and names no business.\n\n- first item\n- second item\n\nThis is the second paragraph of the test text.`)
  await form.getByText('Preview').click()
  await expect(form.getByRole('heading', { name: 'Look at whole albums' })).toBeVisible()
  await form.getByRole('button', { name: 'Save draft' }).click()
  await expect(form).toHaveCount(0)
  await noSideScroll(page)

  await page.getByRole('button', { name: `Publish: ${title}` }).click()
  await page.getByRole('button', { name: 'Publish guide' }).click()
  await expect(page.getByRole('button', { name: `Take offline: ${title}` })).toBeVisible()

  await page.goto('/about')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Guides', exact: true }).click()
  await page.getByRole('link', { name: title }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'second item' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Photography suppliers in City of Kabankalan' })).toBeVisible()
  await noSideScroll(page)

  await page.goto('/admin/guides')
  await page.getByRole('button', { name: `Delete ${title}` }).click()
  await page.getByRole('button', { name: 'Delete guide' }).click()
  await expect(page.getByRole('button', { name: `Delete ${title}` })).toHaveCount(0)
})

test('E2E-27 a town page leads to one service in that town, and stays there', async ({ page }) => {
  await stubExternal(page)
  await signIn(page, 'guest')
  await page.goto('/locations/kabankalan-city')
  await expect(page.getByRole('navigation', { name: 'Services in City of Kabankalan' })).toBeVisible()
  await noSideScroll(page)
  await page.getByRole('navigation', { name: 'Services in City of Kabankalan' }).getByRole('link', { name: /Photography/ }).click()
  await expect(page).toHaveURL(/\/locations\/kabankalan-city\/photography$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Photography in City of Kabankalan' })).toBeVisible()
  await page.getByRole('radio', { name: 'Suppliers' }).click()
  await expect(page).toHaveURL(/\/locations\/kabankalan-city\/photography\?view=suppliers$/)
  await expect(page.locator('main').getByRole('link', { name: 'Rival Studio' }).first()).toBeVisible()
  await noSideScroll(page)
})

test('E2E-27 the market report and the gate for another town show recorded figures', async ({ page }) => {
  await stubExternal(page)
  await signIn(page, 'admin')
  await page.goto('/admin/market')
  await expect(page.getByRole('table', { name: 'By service' }).getByRole('row', { name: /Photography/ })).toBeVisible()
  await noSideScroll(page)
  await page.goto('/admin/taxonomy/locations')
  await expect(page.getByRole('heading', { name: 'Not ready for another town yet' })).toBeVisible()
  await noSideScroll(page)
})

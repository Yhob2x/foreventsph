import { expect } from '@playwright/test'
import { RECEIPT, signIn, stubExternal, test } from './support/browser'

// WP-4.9: a week that runs now, as a visitor and its owner see it, and buying the next one.
test('E2E-26 a featured week shows with its label, counts its visits, and the next one is bought and booked', async ({ page }) => {
  const project = test.info().project.name
  const name = `Sample Weeks ${project}`
  const [category, categoryName] = project === 'desktop' ? ['rentals', 'Rentals & Equipment'] : ['souvenirs', 'Souvenirs & Giveaways']
  await stubExternal(page)
  const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // A visitor sees it above the results, labeled, and it also keeps its normal place.
  await signIn(page, 'guest')
  await page.goto(`/?view=suppliers&category=${category}&location=kabankalan-city`)
  const strip = page.getByRole('region', { name: /featured/i })
  await expect(strip.getByText('Featured', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('link', { name })).not.toHaveCount(1)
  await noSideScroll()
  const counted = page.waitForResponse((response) => response.url().endsWith(`/suppliers/weeks-${project}/views`))
  await strip.getByRole('link', { name }).first().click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  expect((await counted).ok()).toBe(true)
  // The paid place leaves the address, so a copied link is not counted for it.
  await expect(page).toHaveURL(new RegExp(`/suppliers/weeks-${project}$`))

  // The owner reads what the week brought, and buys the next one.
  await signIn(page, 'featurer')
  await page.goto(`/supplier/weeks-${project}/plan`)
  const section = page.getByRole('region', { name: /^Featured week/ })
  await expect(section.getByText('Showing now')).toBeVisible()
  await expect(section.getByText(/1 profile view came from it/)).toBeVisible()
  await expect(section.getByText('1 business is listed here.')).toBeVisible() // its one category and one town are chosen already
  await section.getByRole('radio', { name: /3 places free/ }).first().check()
  await section.getByLabel('Attach receipt').setInputFiles(RECEIPT)
  await section.getByLabel('Reference number (optional)').fill(`E2E-${project}-WEEK-2`)
  await noSideScroll()
  await section.getByRole('button', { name: 'Send for approval' }).click()
  await expect(section.getByText('Waiting for our check')).toBeVisible()

  // The admin checks the payment, which names the week.
  await signIn(page, 'admin')
  await page.goto('/admin/payments')
  const row = page.getByRole('row').filter({ hasText: `E2E-${project}-WEEK-2` })
  await expect(row.getByText(`${categoryName}, City of Kabankalan`)).toBeVisible()
  await row.getByRole('button', { name: `Confirm payment from ${name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm payment' }).click()
  await expect(page.getByText(`Confirmed the featured week payment from ${name}.`)).toBeVisible()
  await page.goto('/admin/featured')
  await expect(page.getByRole('row').filter({ hasText: name }).getByText('Bought by the supplier').first()).toBeVisible()

  await signIn(page, 'featurer')
  await page.goto(`/supplier/weeks-${project}/plan`)
  await expect(section.getByText('Booked', { exact: true })).toBeVisible()
  // Two weeks in any four is the most one business gets.
  await expect(section.getByRole('radio', { name: /At most 2 of your weeks in any 4/ }).first()).toBeDisabled()
})

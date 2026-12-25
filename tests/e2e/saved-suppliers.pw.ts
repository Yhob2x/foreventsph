import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// WP-8.4: compare saved suppliers without a plan.
test('E2E-23 (WP-8.4) save three suppliers, compare two, open a profile and come back', async ({ page }) => {
  const rides = `Sample Rides ${test.info().project.name}`
  await stubExternal(page)
  await signIn(page, 'copier')
  for (const slug of ['sample-studio-0', 'rival-studio', `jobs-${test.info().project.name}`]) {
    await page.goto(`/suppliers/${slug}`)
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Saved' }).first()).toBeVisible()
  }
  await page.goto('/account/saved')
  await page.getByRole('checkbox', { name: `Compare ${rides}` }).check()
  await page.getByRole('checkbox', { name: 'Compare Rival Studio' }).check()
  await page.getByRole('button', { name: 'See 2 side by side' }).click()
  const table = page.getByRole('region', { name: 'Compare suppliers' })
  await expect(table).toBeInViewport()
  await expect(table.getByRole('columnheader', { name: rides })).toBeVisible()
  await expect(table).toContainText('Bridal car fleet₱90,000')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  // Still ticked after a look at a profile.
  await table.getByRole('link', { name: /in portfolio/ }).first().click()
  await expect(page).toHaveURL(/\/suppliers\//)
  await page.goBack()
  await expect(table).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Compare Rival Studio' })).toBeChecked()
})

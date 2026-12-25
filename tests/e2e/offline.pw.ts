import { expect } from '@playwright/test'
import { stubExternal, test } from './support/browser'

// The other tests block the service worker (playwright.config.ts); the offline page comes from it.
test.use({ serviceWorkers: 'allow' })

test('without a connection the site says so, and pages open again once it is back', async ({ page, context }) => {
  await stubExternal(page)
  await page.goto('/contact')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
  })

  await context.setOffline(true)
  const bar = page.getByText('You’re offline. Some content may be outdated.')
  await expect(bar).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await page.getByRole('contentinfo').getByRole('link', { name: 'Terms' }).click()
  await expect(page.getByText('That page could not be opened.')).toBeVisible()
  await expect(page).toHaveURL(/\/contact$/)

  await page.goto('/about')
  await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeVisible()
  await expect(page).toHaveURL(/\/about$/)
  await context.setOffline(false)
  await page.getByRole('link', { name: 'Try again' }).click()
  await expect(page.getByRole('main')).toContainText('foreventsPh')
  await expect(page.getByRole('heading', { name: 'You’re offline' })).toHaveCount(0)
  await expect(bar).toHaveCount(0)
})

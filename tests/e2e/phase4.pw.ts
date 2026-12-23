import { expect, test } from '@playwright/test'
import { signIn, stubExternal } from './support/browser'

// Phase 4 browser checks E2E-11 and E2E-12 (DEVELOPMENT_ROADMAP): manual payment, then a labeled featured place.
// Each browser project has its own paying business (support/fixtures.php), so parallel runs never share it.

test('E2E-11 and E2E-12 a supplier pays for Premium, an admin confirms it, then features the business', async ({ page }) => {
  const project = test.info().project.name
  const name = project === 'desktop' ? 'Sample Lights Desktop' : 'Sample Lights Phone'
  const slug = `billing-${project}`
  await stubExternal(page)

  // E2E-11: the owner sends the payment reference from the Plan tab.
  await signIn(page, 'payer')
  await page.goto(`/supplier/${slug}/plan`)
  await page.getByRole('button', { name: 'Choose Premium' }).click()
  const dialog = page.getByRole('dialog', { name: 'Pay for Premium' })
  await expect(dialog.getByText('Test only: send to GCash')).toBeVisible()
  await dialog.getByLabel('Reference number').fill(`E2E-${project}-0001`)
  await dialog.getByRole('button', { name: 'Send payment details' }).click()
  await expect(page.getByText('Waiting for confirmation').first()).toBeVisible()

  // The admin confirms it in the payment queue.
  await signIn(page, 'admin')
  await page.goto('/admin/payments')
  await page.getByRole('button', { name: `Confirm payment from ${name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Confirm/ }).click()
  await expect(page.getByText(`Confirmed the Premium payment from ${name}.`)).toBeVisible()

  // The plan is active for the owner.
  await signIn(page, 'payer')
  await page.goto(`/supplier/${slug}/plan`)
  await expect(page.getByText(/Paid until/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pay to renew' })).toBeVisible()

  // E2E-12: the admin schedules a labeled place; guests see it above the results, which keep their order.
  await signIn(page, 'admin')
  await page.goto('/admin/featured')
  const form = page.getByRole('form', { name: 'Schedule a featured place' })
  await form.getByLabel('Find business').fill(name)
  await form.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  const manila = (offsetMinutes: number) => new Date(Date.now() + 8 * 3600_000 + offsetMinutes * 60_000).toISOString().slice(0, 16)
  await form.getByLabel('Starts (Manila time)').fill(manila(-5))
  await form.getByLabel('Ends (Manila time)').fill(manila(7 * 24 * 60))
  await form.getByRole('button', { name: 'Schedule' }).click()
  await expect(page.getByText(`${name} is scheduled.`)).toBeVisible()

  await signIn(page, 'guest')
  const organic = await (await page.request.get('/api/v1/suppliers?per_page=50')).json()
  await page.goto('/?view=suppliers')
  const strip = page.getByRole('region', { name: /featured/i })
  await expect(strip.getByRole('link', { name }).first()).toBeVisible()
  await expect(strip.getByText('Featured', { exact: true }).first()).toBeVisible()
  const after = await (await page.request.get('/api/v1/suppliers?per_page=50')).json()
  expect(after.data.map((s: { slug: string }) => s.slug)).toEqual(organic.data.map((s: { slug: string }) => s.slug))
})

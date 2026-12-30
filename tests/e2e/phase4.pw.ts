import { expect, type Locator } from '@playwright/test'
import { RECEIPT, signIn, stubExternal, test } from './support/browser'

// Phase 4 browser checks E2E-11 and E2E-12 (DEVELOPMENT_ROADMAP): manual payment, then a labeled featured place.
// Each browser project has its own paying business (support/fixtures.php), so parallel runs never share it.

test('E2E-11 and E2E-12 a supplier pays for Pro, an admin confirms it, then features the business', async ({ page }) => {
  const project = test.info().project.name
  const name = project === 'desktop' ? 'Sample Lights Desktop' : 'Sample Lights Phone'
  const slug = `billing-${project}`
  await stubExternal(page)

  // E2E-11: the owner pays with the QR code and sends the receipt from the Plan tab.
  await signIn(page, 'payer')
  await page.goto(`/supplier/${slug}/plan`)
  await page.getByRole('button', { name: 'Choose Pro' }).click()
  const dialog = page.getByRole('dialog', { name: 'Pay for Pro' })
  await expect(dialog.getByText('Test only: send to GCash')).toBeVisible()
  // The browser may load the picture: signed in, private, and allowed by the page's rules.
  const loaded = (image: Locator) => expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
  await loaded(dialog.getByRole('img', { name: 'QR code to pay foreventsPh' }))
  const saved = page.waitForEvent('download')
  await dialog.getByRole('link', { name: 'Save QR picture' }).click()
  expect((await (await saved).createReadStream()).readable).toBe(true)
  await expect(dialog.getByRole('button', { name: 'Send for approval' })).toBeDisabled()
  await dialog.getByLabel('Attach receipt').setInputFiles(RECEIPT)
  await dialog.getByLabel('Reference number (optional)').fill(`E2E-${project}-0001`)
  await dialog.getByRole('button', { name: 'Send for approval' }).click()
  await expect(page.getByText('Waiting for confirmation').first()).toBeVisible()

  // The admin opens the receipt and confirms it in the payment queue.
  await signIn(page, 'admin')
  await page.goto('/admin/payments')
  await page.getByRole('button', { name: `View receipt: ${name}, Pro, ₱299` }).click()
  await loaded(page.getByRole('dialog', { name: 'Receipt' }).getByRole('img'))
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: `Confirm payment from ${name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Confirm/ }).click()
  await expect(page.getByText(`Confirmed the Pro payment from ${name}.`)).toBeVisible()

  // The plan is active for the owner.
  await signIn(page, 'payer')
  await page.goto(`/supplier/${slug}/plan`)
  await expect(page.getByText(/Paid until/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pay to renew' })).toBeVisible()

  // Paying for a year now loses no days: the year is added after the month already paid (BR-233).
  await page.getByRole('button', { name: 'Pay to renew' }).click()
  await page.getByRole('radio', { name: /^1 year/ }).check()
  const year = page.getByRole('dialog', { name: 'Pay for Pro' })
  await expect(year.getByText(/^You keep the time you have\. The new 1 year is added after /)).toBeVisible()
  await year.getByLabel('Attach receipt').setInputFiles(RECEIPT)
  await year.getByLabel('Reference number (optional)').fill(`E2E-${project}-0002`)
  await year.getByRole('button', { name: 'Send for approval' }).click()
  await expect(page.getByText('Waiting for confirmation').first()).toBeVisible()

  await signIn(page, 'admin')
  await page.goto('/admin/payments')
  await page.getByRole('button', { name: `Confirm payment from ${name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Confirm/ }).click()
  await expect(page.getByText(`Confirmed the Pro payment from ${name}.`)).toBeVisible()

  await signIn(page, 'payer')
  await page.goto(`/supplier/${slug}/plan`)
  const paidUntil = (await page.getByText(/^Paid until /).innerText()).replace('Paid until ', '')
  // A year and at least most of a month: more than 390 days away.
  expect(Date.parse(paidUntil) - Date.now()).toBeGreaterThan(390 * 24 * 3600_000)

  // E2E-12: the admin schedules a labeled place; guests see it above the results, which keep their order.
  await signIn(page, 'admin')
  await page.goto('/admin/featured')
  const form = page.getByRole('form', { name: 'Schedule a featured place' })
  await form.getByLabel('Find business').fill(name)
  await form.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  const manila = (offsetMinutes: number) => new Date(Date.now() + 8 * 3600_000 + offsetMinutes * 60_000).toISOString().slice(0, 16)
  await form.getByLabel('Starts (Manila time)').fill(manila(-5))
  await form.getByLabel('Ends (Manila time)').fill(manila(7 * 24 * 60))
  await form.getByLabel(/^Why this business/).fill('Browser test')
  await form.getByLabel('No payment for this place').check()
  await form.getByRole('button', { name: 'Schedule' }).click()
  await expect(page.getByText(`${name} is scheduled.`)).toBeVisible()

  await signIn(page, 'guest')
  const organic = await (await page.request.get('/api/v1/suppliers?per_page=50')).json()
  await page.goto('/?view=suppliers')
  const strip = page.getByRole('region', { name: /featured/i })
  await expect(strip.getByRole('link', { name }).first()).toBeVisible()
  await expect(strip.getByText('Featured', { exact: true }).first()).toBeVisible()
  const after = await (await page.request.get('/api/v1/suppliers?per_page=50')).json()
  // Other tests publish suppliers meanwhile, so only the ones listed before count.
  const before = organic.data.map((s: { slug: string }) => s.slug)
  expect(after.data.map((s: { slug: string }) => s.slug).filter((item: string) => before.includes(item))).toEqual(before)

  // The admin ends that plan and gives another one without payment, through the real form and API.
  await signIn(page, 'admin')
  await page.goto('/admin/payments')
  await page.getByRole('button', { name: `End now: plan of ${name}` }).click()
  const ending = page.getByRole('dialog', { name: 'End plan now' })
  await ending.getByLabel('Reason').fill('Browser test')
  await ending.getByRole('button', { name: 'End plan now' }).click()
  await expect(page.getByText(`Ended the Pro plan of ${name}.`)).toBeVisible()
  await page.getByRole('button', { name: 'Give a plan' }).click()
  const give = page.getByRole('form', { name: 'Give a plan' })
  await give.getByLabel('Find business').fill(name)
  await give.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await give.getByLabel('Reason').fill('Friend')
  await give.getByRole('button', { name: 'Give plan' }).click()
  await expect(page.getByText(`Gave Pro to ${name}.`)).toBeVisible()
})

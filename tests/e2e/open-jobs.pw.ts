import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

test.use({ actionTimeout: 10_000 })

// WP-8.1: a customer lets other suppliers apply; one that matching did not pick finds the job and wins it.
test('E2E-22 (WP-8.1) open jobs: allow applications, find the job, apply with a proposal, accept', async ({ page }) => {
  test.setTimeout(90_000)
  const project = test.info().project.name
  const business = `Sample Rides ${project}`
  const date = new Date(Date.now() + (project === 'phone' ? 71 : 70) * 86_400_000).toISOString().slice(0, 10)
  const shown = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(new Date(`${date}T00:00:00`))
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0)
  await stubExternal(page)

  await signIn(page, 'client')
  await page.goto('/account/event-requests/new')
  await page.getByRole('checkbox', { name: 'Transportation' }).check()
  await page.getByLabel(/Event type/).selectOption('wedding')
  await page.getByLabel(/Event date/).fill(date)
  await page.getByLabel(/Town or city/).selectOption('kabankalan-city')
  await page.getByLabel(/Guests/).fill('60')
  await page.getByLabel(/Total budget/).fill('12,000')
  await page.getByLabel(/Notes/).fill('Two vans from the church, call 0917 555 0123')
  await page.getByRole('checkbox', { name: /I agree/ }).check()
  await page.getByRole('checkbox', { name: /Get more offers/ }).check()
  await fits()
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()

  // Matching did not pick this business, so its inbox is empty and points to Open jobs.
  await signIn(page, 'applicant')
  await page.goto(`/supplier/jobs-${project}/leads`)
  await expect(page.getByRole('heading', { name: 'No leads yet' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Leads' }).getByRole('link', { name: 'Open jobs' }).click()
  const job = page.getByRole('list', { name: 'Open jobs' }).getByRole('listitem').filter({ hasText: shown })
  await expect(job.getByText('5 of 5 places left')).toBeVisible()
  await expect(job).not.toContainText('Two vans')
  await expect(job).not.toContainText('Test Client')
  await fits()
  await page.setViewportSize({ width: 768, height: 1000 })
  await fits()
  await page.setViewportSize(project === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 900 })
  await job.getByRole('button', { name: /^Apply/ }).click()

  const lead = page.getByRole('region', { name: 'Lead details' })
  await expect(lead.getByText('The customer sees your application when you send a proposal.')).toBeVisible()
  await expect(lead.getByText('Two vans from the church, call [contact removed]')).toBeVisible()
  await lead.getByRole('button', { name: 'Send a proposal' }).click()
  const form = lead.getByRole('form', { name: 'Proposal' })
  await form.getByLabel('Title').fill('Two vans for the day')
  await form.getByLabel('Description').fill('Van with driver')
  await form.getByLabel(/Unit price/).fill('6000')
  await form.getByLabel('Valid until').fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10))
  await form.getByRole('button', { name: 'Send proposal' }).click()
  await expect(lead.getByRole('region', { name: 'Your proposal' }).getByText(/Proposal sent · Valid until/)).toBeVisible()
  await fits()

  // The customer sees who applied, stops new applications and accepts the offer.
  await signIn(page, 'client')
  await page.goto('/account/event-requests')
  await expect(page.getByText('1 supplier applied')).toBeVisible()
  await expect(page.getByText('Applied to your request')).toBeVisible()
  await fits()
  await page.getByRole('button', { name: 'Stop applications' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stop applications' }).click()
  await expect(page.getByRole('button', { name: 'Stop applications' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Accept' }).click()
  const accept = page.getByRole('dialog', { name: `Accept ${business}'s proposal?` })
  await accept.getByRole('checkbox').check()
  await accept.getByRole('button', { name: 'Accept proposal' }).click()
  await expect(page.getByText(`You accepted ${business}'s proposal.`)).toBeVisible()
})

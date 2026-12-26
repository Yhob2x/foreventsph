import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'
import { E2E_URL } from './support/env'

// WP-6.2 to 6.7 end to end: an admin changes what a plan starts with, one person runs the whole event in it, a
// supplier answers with a proposal, and a second person gets in as administrator. One event type per browser project.

// The API takes the session cookie only from the app's own pages.
const own = { headers: { Referer: E2E_URL, Accept: 'application/json' } }

test.use({ actionTimeout: 10_000 }) // a missing control fails at once, not after the whole journey

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')

test('E2E-20 (WP-6.2 to 6.7) event organizer: starter lists, event day, payments, guests, documents, proposals, administrator', async ({ page }) => {
  test.setTimeout(150_000) // one journey of four people
  const project = test.info().project.name
  const [type, typeName, daysAhead] = project === 'phone' ? ['anniversary', 'Anniversary', 53] as const : ['graduation', 'Graduation', 52] as const
  const title = `Family ${type} ${project}`
  const firstTask = `Book the function hall ${project}`
  await stubExternal(page)

  // The admin changes the first task a plan of this type starts with.
  await signIn(page, 'admin')
  await page.goto('/admin/taxonomy/event-types')
  await page.getByRole('link', { name: `Starter lists for ${typeName}` }).click()
  await page.getByRole('group', { name: 'Task 1', exact: true }).getByLabel('Task', { exact: true }).fill(firstTask)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Save lists' }).click()
  await expect(page.getByText('Saved. New plans of this type start with these lists.')).toBeVisible()

  // A new plan of that type starts with it.
  await signIn(page, 'copier')
  await page.goto('/account/plans/new')
  await page.getByLabel('Name your plan').fill(title)
  await page.locator('label').filter({ has: page.locator(`input[name="event_type"][value="${type}"]`) }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  const date = new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel(/date/i).first().fill(date)
  await page.getByLabel(/Town or city/).selectOption('kabankalan-city')
  await page.getByLabel(/budget/i).first().fill('60,000')
  await page.getByLabel(/guests/i).first().fill('80')
  for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Create plan', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  const plan = new URL(page.url()).pathname
  await page.goto(`${plan}/checklist`)
  await expect(page.getByText(firstTask)).toBeVisible()

  // The program of the day.
  await page.goto(`${plan}/event-day`)
  await page.getByRole('button', { name: 'Add entry' }).first().click()
  const entry = page.getByRole('dialog', { name: 'Add an entry' })
  await entry.getByLabel('What happens?').fill('Thanksgiving mass')
  await entry.getByLabel('Starts').fill('09:30')
  await entry.getByRole('button', { name: 'Add entry' }).click()
  await expect(page.getByText(/9:30 AM/)).toBeVisible()

  // A quote, then a down payment: what is left follows from both.
  await page.goto(`${plan}/budget`)
  await page.getByRole('button', { name: 'Add item' }).click()
  const item = page.getByRole('dialog', { name: 'Add a budget item' })
  await item.getByLabel('What is it for?').fill('Buffet')
  await item.getByLabel('Quoted by the supplier (PHP)').fill('50,000')
  await item.getByRole('button', { name: 'Add item' }).click()
  await page.getByRole('button', { name: 'Record payment' }).click()
  const payment = page.getByRole('dialog', { name: 'Record a payment' })
  await payment.getByLabel('What did you pay for?').fill('Down payment')
  await payment.getByLabel('Amount (PHP)').fill('10,000')
  await payment.getByLabel('Budget item').selectOption({ label: 'Buffet' })
  await payment.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.locator('dl').locator('div').filter({ hasText: 'Still to pay' }).first()).toContainText('40,000')

  // Guests from a file: one wrong row stops it, the corrected file goes in, and one family arrives.
  await page.goto(`${plan}/guests`)
  await page.getByRole('button', { name: 'Import' }).click()
  const files = page.getByRole('dialog', { name: 'Import a guest list' })
  const list = (seats: string) => ({ name: 'guests.csv', mimeType: 'text/csv', buffer: Buffer.from(`Name,Group,Seats,Reply\nSantos family,Family,${seats},attending\nPlus one,Friends,1,invited\nPlus one,Friends,1,invited\n`) })
  await files.getByLabel('CSV file').setInputFiles(list('four'))
  await files.getByRole('button', { name: 'Import' }).click()
  await expect(files.getByRole('alert')).toContainText('Row 2')
  await files.getByLabel('CSV file').setInputFiles(list('4'))
  await files.getByRole('button', { name: 'Import' }).click()
  await expect(page.getByText('3 guests added.')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Arrived Santos family' }).check()
  await expect(page.getByText('Santos family arrived.')).toBeVisible()
  await page.goto(plan)
  await expect(page.getByText('Test Copier imported 3 guests')).toBeVisible()

  // A contract, stored privately and downloaded again.
  await page.goto(`${plan}/documents`)
  await page.getByRole('button', { name: 'Upload' }).click()
  const upload = page.getByRole('dialog', { name: 'Upload a document' })
  await upload.locator('input[type="file"]').setInputFiles({ name: 'hall contract.pdf', mimeType: 'application/pdf', buffer: PDF })
  await upload.getByRole('button', { name: 'Upload' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download hall contract.pdf' }).click()])
  expect(download.suggestedFilename()).toBe('hall contract.pdf')

  // Ask for offers from the plan: its details are filled in, and the supplier learns nothing about the plan.
  await page.goto(`${plan}/proposals`)
  await page.getByRole('link', { name: 'Ask for offers' }).click()
  await expect(page.getByLabel(/Event date/)).toHaveValue(date)
  await expect(page.getByLabel(/Guests/)).toHaveValue('80')
  // Services the plan still needs are ticked, up to the most one request takes: make room for the fixture supplier's.
  const services = page.getByRole('group', { name: /What do you need/ }).getByRole('checkbox')
  await expect(services.and(page.locator(':checked'))).toHaveCount(5)
  await services.and(page.locator(':checked')).first().uncheck()
  await page.getByRole('checkbox', { name: 'Photography' }).check()
  await page.getByRole('checkbox', { name: /I agree/ }).check()
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()
  const shown = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T00:00:00`))
  await signIn(page, 'supplier')
  await page.goto('/supplier/sample-studio-0/leads')
  await page.getByRole('button', { name: new RegExp(`Photography · .*${shown}`) }).click()
  const lead = page.getByRole('region', { name: 'Lead details' })
  await expect(lead).not.toContainText(title)
  await lead.getByRole('button', { name: 'Send a proposal' }).click()
  const form = lead.getByRole('form', { name: 'Proposal' })
  await form.getByLabel('Title').fill(`E2E-20 coverage ${project}`)
  await form.getByLabel('Description').fill('Photo coverage')
  await form.getByLabel(/Unit price/).fill('9000')
  await form.getByLabel(/Not included/).fill('Travel outside the city')
  await form.getByLabel(/Are you free/).selectOption({ label: 'Yes, we are free' })
  await form.getByLabel('Valid until').fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10))
  await form.getByRole('button', { name: 'Send proposal' }).click()
  await expect(lead.getByRole('region', { name: 'Your proposal' }).getByText(/Proposal sent · Valid until/)).toBeVisible()

  // It shows in the plan and becomes one of its suppliers. That is a note, not a booking.
  await signIn(page, 'copier')
  await page.goto(`${plan}/proposals`)
  await page.getByRole('button', { name: 'Save to plan Sample Studio' }).click()
  await expect(page.getByText('In your plan').first()).toBeVisible()
  await page.goto(`${plan}/suppliers`)
  await expect(page.getByLabel('Status of Sample Studio')).toHaveValue('quoted')

  // An administrator joins, sees the private lists and invites others, but cannot share or delete the plan.
  await page.goto(`${plan}/people`)
  await page.getByLabel('Their Google email').fill(`helper-${project}@example.test`)
  await page.getByLabel('What they can do').selectOption({ label: 'Can manage' })
  await page.getByRole('button', { name: 'Make link' }).click()
  const invite = await page.getByLabel(/^Link for/).inputValue()
  await signIn(page, 'helper')
  expect((await page.request.get(`/api/v1/me/event-plans/${plan.split('/').pop()}/guests`, own)).status()).toBe(404)
  await page.goto(new URL(invite).pathname)
  await page.getByRole('button', { name: 'Join plan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await page.goto(`${plan}/guests`)
  await expect(page.getByText('Santos family 4 seats')).toBeVisible()
  await page.goto(`${plan}/people`)
  await expect(page.getByLabel('What they can do').getByRole('option', { name: 'Can manage' })).toHaveCount(0)
  await page.getByLabel('Their Google email').fill('cousin@example.test')
  await page.getByRole('button', { name: 'Make link' }).click()
  await expect(page.getByLabel(/^Link for/)).toBeVisible()
  // Only their own requests' proposals show, and the plan cannot be shared by them.
  await page.goto(`${plan}/proposals`)
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(`E2E-20 coverage ${project}`)).toHaveCount(0)
  await page.goto(`${plan}/publish`)
  await expect(page.getByRole('button', { name: 'See what people will see' })).toHaveCount(0)

  // The site admin has no way in, and puts the standard lists back.
  await signIn(page, 'admin')
  expect((await page.request.get(`/api/v1/me/event-plans/${plan.split('/').pop()}`, own)).status()).toBe(404)
  await page.goto(`/admin/taxonomy/event-types/${type}/starter`)
  await page.getByRole('button', { name: 'Use the standard lists' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Use standard lists' }).click()
  await expect(page.getByText('The standard lists are back.')).toBeVisible()
})

// WP-8.2: an organizer offers a whole event, a customer compares it with their own plan, asks, and both run the event together.
test('E2E-21 (WP-8.2) full event package: offer, compare with a plan, ask, start the event, client events', async ({ page }) => {
  test.setTimeout(120_000)
  const project = test.info().project.name
  const organizer = `Sample Organizer ${project}`
  const offer = `Complete wedding ${project}`
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0)
  await stubExternal(page)

  await signIn(page, 'organizer')
  await page.goto(`/supplier/whole-event-${project}/services`)
  await page.getByRole('button', { name: 'Add package' }).click()
  const form = page.getByRole('dialog', { name: 'Add package' })
  await form.getByLabel('Package name').fill(offer)
  await form.getByRole('radio', { name: 'Whole-event package' }).check()
  await form.getByLabel('Kind of event').selectOption('wedding')
  await form.getByLabel('Album of an event like this').selectOption({ label: `Whole event ${project}` })
  await form.getByLabel('Pricing type').selectOption('fixed')
  await form.getByLabel('Price (₱)').fill('150,000')
  await form.getByRole('button', { name: 'Add item' }).click()
  await page.keyboard.type('Venue styling')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Food for 100 guests')
  await form.getByRole('button', { name: 'Save package' }).click()
  await expect(page.getByText('It shows in Full packages.')).toBeVisible()

  // The customer starts a plan of their own first, with one cost.
  await signIn(page, 'client')
  await page.goto('/account/plans')
  const made = await page.evaluate(async () => {
    const token = decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '')
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': token }
    const plan = await (await fetch('/api/v1/me/event-plans', { method: 'POST', headers, body: JSON.stringify({ request_key: crypto.randomUUID(), title: 'Our wedding', event_type: 'wedding', location: 'kabankalan-city', checklist: 'empty' }) })).json()
    await fetch(`/api/v1/me/event-plans/${plan.data.id}/budget-items`, { method: 'POST', headers, body: JSON.stringify({ name: 'Catering', planned_amount: '170000' }) })
    return plan.data.id as string
  })
  await page.goto(`/account/plans/${made}/budget`)
  await page.getByRole('button', { name: 'Compare with full packages' }).click()
  await page.getByLabel('Package to compare').selectOption({ label: `${offer} by ${organizer}, ₱150,000` })
  await expect(page.getByText('The package is ₱20,000 less than your own plan')).toBeVisible()
  await page.getByRole('checkbox', { name: /Catering/ }).uncheck()
  await expect(page.getByText('The package is ₱150,000 more than your own plan')).toBeVisible()
  await fits()

  // The package on its own page, and on the profile it opens.
  await page.goto('/full-packages')
  await fits()
  await page.getByRole('link', { name: offer }).click()
  const offers = page.getByRole('dialog', { name: 'Packages and services' })
  await expect(offers.getByText('Covers the whole event: Wedding')).toBeVisible()
  await fits()
  await offers.getByRole('button', { name: `Send inquiry about ${offer}` }).click()
  const inquiry = page.getByRole('dialog', { name: `Message ${organizer}` })
  await expect(inquiry.getByLabel('Service or package (optional)')).toHaveValue(`package:${offer}`)
  await inquiry.getByRole('checkbox').check()
  await inquiry.getByRole('button', { name: 'Send and open Messenger' }).click()
  await expect(page.getByRole('heading', { name: 'Your inquiry is sent' })).toBeVisible()

  await page.goto('/account/inquiries')
  await page.getByRole('button', { name: 'Start the event' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Start the event' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `Wedding with ${organizer}` })).toBeVisible()
  const event = new URL(page.url()).pathname
  await fits()

  // The organizer finds it among their client events and can work in it.
  await signIn(page, 'organizer')
  await page.goto('/account/plans')
  await page.getByRole('button', { name: 'Client events (1)' }).click()
  await page.getByRole('link', { name: `Wedding with ${organizer}` }).click()
  await expect(page).toHaveURL(new RegExp(event))
  await page.goto(`${event}/checklist`)
  await expect(page.getByText('Food for 100 guests')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add task' }).first()).toBeVisible()
  // The customer's own plan stays private.
  expect((await page.request.get(`/api/v1/me/event-plans/${made}`, own)).status()).toBe(404)
})

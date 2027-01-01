import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { signIn, stubExternal, type Role, test } from './support/browser'

// Phase 1 browser checks E2E-01…E2E-05 (DEVELOPMENT_ROADMAP §6) against the real app and synthetic fixtures
// (support/fixtures.php). Google sign-in and uploads are proven server-side by `php artisan test`.

async function open(page: Page, role: Role, path: string) {
  await stubExternal(page)
  await signIn(page, role)
  await page.goto(path)
}

/** In the side column on desktop, in the bar at the bottom on phones. */
const messageButton = (page: Page) => page.getByRole('button', { name: /^Message / }).filter({ visible: true })

test('E2E-01 a signed-in supplier lands on the profile named after the business', async ({ page }) => {
  await open(page, 'supplier', '/supplier/profile')
  await expect(page).toHaveURL(/\/supplier\/sample-studio$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sample Studio' })).toBeVisible()
  // Phones show the Go live steps first, without a second list of the same things.
  await expect(page.getByRole('button', { name: 'Add Facebook link (required)' })).toBeVisible({ visible: test.info().project.name === 'desktop' })
})

test('E2E-02 services, photos and limits open as tabs inside the profile', async ({ page }) => {
  await open(page, 'supplier', '/supplier/sample-studio')
  await page.getByRole('navigation', { name: 'Your profile' }).getByRole('link', { name: 'Services' }).click()
  await expect(page).toHaveURL(/\/supplier\/sample-studio\/services$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sample Studio' })).toBeAttached()

  await page.goto('/supplier/portfolio')
  await expect(page).toHaveURL(/\/supplier\/sample-studio\/photos$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Manage photos' })).toBeVisible()
  await expect(page.getByText(/3 of 12/)).toBeVisible()
})

test('a shared address goes on to the profile, and its town has a page (WP-7.1)', async ({ page }) => {
  await open(page, 'guest', '/share/suppliers/sample-studio-0')
  await expect(page).toHaveURL(/\/suppliers\/sample-studio-0$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sample Studio' })).toBeVisible()
  const town = page.getByRole('link', { name: 'City of Kabankalan' }).filter({ visible: true }).first()
  await town.click()
  await expect(page.getByRole('heading', { level: 1, name: /Suppliers serving City of Kabankalan/ })).toBeVisible()
})

test('E2E-03 supplier can reach verification and the admin can reach the review queues', async ({ page }) => {
  await open(page, 'supplier', '/supplier/sample-studio/verification')
  await expect(page.getByRole('heading', { level: 2, name: /verification/i }).first()).toBeVisible()

  await signIn(page, 'admin')
  await page.goto('/admin/publication-review')
  await expect(page.getByRole('heading', { level: 1, name: 'Publication review' })).toBeVisible()
  await page.goto('/admin/verifications')
  await expect(page.getByRole('heading', { level: 1, name: 'Verification review' })).toBeVisible()
})

test('E2E-04 guest searches on Home, switches to Suppliers, opens a profile and its gallery', async ({ page }) => {
  await open(page, 'guest', '/')
  // Room for the scrollbar is always kept, so switching tabs never shifts the page sideways.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter)).toBe('stable')
  // The search border changes only while typing, not when the Work | Suppliers switch has focus.
  const searchField = page.getByLabel('Search work and suppliers')
  const border = () => searchField.evaluate((input) => {
    let box = input.parentElement!
    while (getComputedStyle(box).borderTopWidth === '0px') box = box.parentElement!
    return getComputedStyle(box).borderTopColor
  })
  const idle = await border()
  await searchField.focus()
  expect(await border()).not.toBe(idle)
  await page.getByRole('radio', { name: 'Work' }).focus()
  expect(await border()).toBe(idle)
  await searchField.fill('photographer')
  await page.getByLabel('Search work and suppliers').press('Enter')
  await expect(page).toHaveURL(/\/\?q=photographer$/)
  // Home scrolls without end, so its footer is a bar fixed at the bottom (WP-2.2c).
  // Phones have the tab bar there instead (WP-9.41).
  await expect(test.info().project.name === 'phone' ? page.getByRole('navigation', { name: 'Quick links' }) : page.getByRole('contentinfo')).toBeInViewport()
  await page.getByRole('radio', { name: 'Suppliers' }).click()
  await expect(page).toHaveURL(/view=suppliers/)

  await page.getByRole('link', { name: /Sample Studio/ }).first().click()
  await expect(page).toHaveURL(/\/suppliers\/sample-studio-0/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sample Studio' })).toBeVisible()
  await page.locator('[id^="photo-"]').first().click()
  await expect(page.getByRole('dialog', { name: /Photo by/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.goto('/suppliers/hidden-draft')
  // Unpublished suppliers are a 404 from Laravel, with the app's not-found page.
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
})

test('photo viewer: a sideways swipe on a touch screen moves to the next photo (UX_UI_AUDIT G-1)', async ({ page }) => {
  test.skip(test.info().project.name !== 'phone', 'touch screens only')
  await stubExternal(page)
  await page.goto('/suppliers/sample-studio-0')
  await page.locator('[id^="photo-"]').first().click()
  const viewer = page.getByRole('dialog', { name: /Photo by/ })
  await expect(viewer).toContainText(/1 of \d+/)
  const box = (await viewer.locator('.touch-pan-y').boundingBox())!
  const y = box.y + box.height / 2
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: string, x: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await touch('touchStart', box.x + box.width - 20)
  for (const x of [box.x + box.width - 60, box.x + box.width - 120]) await touch('touchMove', x)
  await touch('touchEnd', 0)
  await expect(viewer).toContainText(/2 of \d+/)
})

test('E2E-05 guest sends an inquiry with consent and Messenger opens with the copied message', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page, 'guest', '/suppliers/sample-studio-0')
  await messageButton(page).click()
  const form = page.getByRole('dialog', { name: 'Message Sample Studio' })
  await form.locator('input[name=contact_name]').fill('Sample Customer')
  await form.locator('input[name=contact_mobile]').fill('09170000001')
  await form.locator('textarea[name=message]').fill('Sample inquiry for a wedding in June, about 100 guests.')
  await form.locator('input[name=consent]').check()

  const messenger = context.waitForEvent('page')
  await form.getByRole('button', { name: 'Send and open Messenger' }).click()
  await expect(await messenger).toHaveURL(/^https:\/\/m\.me\/example\?text=.*Sample%20Customer/)
  await expect(page.getByText(/with your message filled in|If the message box is empty/)).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('Sample Customer')
  expect(copied).not.toMatch(/\n\n\n/)

  await signIn(page, 'supplier')
  await page.goto('/supplier/sample-studio-0/inquiries')
  await expect(page.getByText('Sample Customer').first()).toBeVisible()
})

test('opening the Sort menu does not move the page', async ({ page }) => {
  await open(page, 'guest', '/?view=suppliers')
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 500 }) // tall enough content, so the page scrolls
  // A handle, because Radix hides the rest of the page from the accessibility tree while the menu is open.
  const filter = (await page.getByRole('button', { name: /^Filter/ }).elementHandle())!
  const before = (await filter.boundingBox())!.x
  await page.getByRole('combobox', { name: 'Sort' }).click()
  await expect(page.getByRole('option', { name: 'Recommended' })).toBeVisible()
  expect((await filter.boundingBox())!.x).toBe(before)
})

// Responsive and basic accessibility checks for the Phase 1 pages (UI_UX_GUIDELINES §13–§15).
test('E2E-06 (WP-2.2, WP-2.3) customer saves a supplier and appreciates a feed photo, then finds the supplier in Saved', async ({ page }) => {
  await open(page, 'customer', '/?feed=all')
  await page.locator('article img').first().click()
  const viewer = page.getByRole('dialog', { name: /Photo by/ })
  await expect(viewer).toBeVisible()
  // Whose photo comes first depends on which businesses other tests have published by now.
  const supplier = (await viewer.getByRole('link', { name: /^View / }).getAttribute('aria-label'))!.replace('View ', '')
  await expect(page).toHaveURL(/\/\?feed=all$/)
  // Every action fits the screen; on phones the first and last were once cut off.
  const actions = viewer.getByRole('group', { name: 'Supplier actions' }).locator('a, button')
  for (const action of await actions.all()) {
    const box = (await action.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
  await viewer.getByRole('button', { name: 'More Like This' }).click()
  await expect(viewer.getByRole('region', { name: 'More Like This' })).toBeVisible()
  await viewer.getByRole('button', { name: 'Save' }).click()
  await expect(viewer.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true')
  // WP-2.3: appreciate the photo; the count goes up by one.
  // The other browser project may appreciate the same photo, so read the count rather than assume it.
  const appreciate = viewer.getByRole('button', { name: /^Appreciate(, \d+)?$/ })
  const count = Number((await appreciate.getAttribute('aria-label'))!.match(/\d+/)?.[0] ?? 0)
  await appreciate.click()
  await expect(viewer.getByRole('button', { name: `Appreciated, ${count + 1}` })).toHaveAttribute('aria-pressed', 'true')
  await viewer.getByRole('button', { name: 'Close' }).click()
  // Back closes the viewer and keeps the page, its address and its scroll position.
  await page.locator('article img').last().click()
  await expect(viewer).toBeVisible()
  const scroll = await page.evaluate(() => window.scrollY)
  await page.goBack()
  await expect(viewer).toBeHidden()
  await expect(page).toHaveURL(/\/\?feed=all$/)
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll)
  // A link inside the viewer takes over its history entry: one Back returns to the feed.
  await page.locator('article img').first().click()
  await viewer.getByRole('link', { name: /^View / }).click()
  await expect(page).toHaveURL(/\/suppliers\//)
  const visited = await page.evaluate(() => window.history.length)
  await page.goBack()
  await expect(page).toHaveURL(/\/\?feed=all$/)
  await expect(viewer).toBeHidden()
  expect(await page.evaluate(() => window.history.length)).toBe(visited)

  await page.getByLabel('Account menu').click()
  // The account pages list the same links beside the page and the toast offers one too, so these are the menu's.
  await page.getByRole('banner').getByRole('link', { name: 'Saved' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Saved' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: supplier })).toBeVisible()
  // WP-2.6: inquiry history opens from the same menu.
  await page.getByLabel('Account menu').click()
  await page.getByRole('banner').getByRole('link', { name: 'Inquiries' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Inquiries' })).toBeVisible()
})

test('E2E-07/E2E-09 (WP-2.5, WP-3.1, WP-3.2) customer sends a multi-category request; the matched supplier sees limited details and declines', async ({ page }) => {
  await open(page, 'customer', '/account/event-requests/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Ask for offers' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Catering' }).check()
  await page.getByRole('checkbox', { name: 'Photography' }).check()
  await page.getByLabel(/Event type/).selectOption({ index: 1 })
  // A different date per browser project, so each run finds its own lead in the shared supplier inbox.
  const date = new Date(Date.now() + (test.info().project.name === 'phone' ? 31 : 30) * 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel(/Event date/).fill(date)
  await page.getByLabel(/Town or city/).selectOption('kabankalan-city')
  await page.getByLabel(/Guests/).fill('100')
  await page.getByRole('checkbox', { name: /I agree/ }).check()
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()
  await expect(page.getByText("We're sharing your event details with matching suppliers. They don't see your name, phone or email.")).toBeVisible()
  await page.getByRole('link', { name: 'View your requests' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Event requests' })).toBeVisible()
  // The sync queue matched it at once: the verified Photography fixture serves Kabankalan; no caterer exists (BR-158).
  // Sample Studio and Rival Studio both match (fixtures.php).
  await expect(page.getByText('Shared with 2 suppliers').first()).toBeVisible()
  await expect(page.getByText(/couldn't find a matching supplier for Catering yet/).first()).toBeVisible()

  // E2E-09: the matched supplier gets an in-app notice without customer contact.
  await signIn(page, 'supplier')
  await page.goto('/account/notifications')
  await expect(page.getByText('New event request lead for Photography in City of Kabankalan.').first()).toBeVisible()

  // WP-3.2: the lead inbox tab shows the limited fields only (§8.5) and declining is free.
  // The notice opens the inbox of the business that got the lead (?business=).
  await page.getByRole('listitem').filter({ hasText: 'New event request lead for Photography' }).first().getByRole('link', { name: 'Open' }).click()
  await expect(page.getByRole('heading', { name: 'Leads', exact: true })).toBeVisible()
  const shown = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T00:00:00`))
  await page.getByRole('button', { name: new RegExp(`Photography · .*${shown}`) }).click()
  const detail = page.getByRole('region', { name: 'Lead details' })
  await expect(detail.getByText('Catering, Photography').or(detail.getByText('Photography, Catering'))).toBeVisible()
  await expect(detail.getByText('Customer contact details are shared only if the customer chooses you.')).toBeVisible()
  await expect(detail).not.toContainText('@')
  await detail.getByRole('button', { name: 'Decline' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/Reason/).selectOption('not_a_fit')
  await dialog.getByRole('button', { name: 'Decline lead' }).click()
  await expect(detail.getByText('You declined this lead: not a fit for my services.')).toBeVisible()
  // Expiry, caps, fairness, idempotency and lead_matches are proven by `php artisan test` (EventRequestsApiTest, LeadMatchingApiTest, LeadInboxApiTest).
})

test('E2E-10 (WP-3.3, part) supplier sends a proposal with the contact still hidden; the customer opens it and declines', async ({ page }) => {
  // Accepting is the WP-3.4 test below; this covers sending, viewing and declining.
  await open(page, 'customer', '/account/event-requests/new')
  await page.getByRole('checkbox', { name: 'Photography' }).check()
  await page.getByLabel(/Event type/).selectOption({ index: 1 })
  const date = new Date(Date.now() + (test.info().project.name === 'phone' ? 46 : 45) * 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel(/Event date/).fill(date)
  await page.getByLabel(/Town or city/).selectOption('kabankalan-city')
  await page.getByLabel(/Guests/).fill('80')
  await page.getByLabel(/Notes/).fill('Garden party. Text me at 0917 555 0110')
  await page.getByRole('checkbox', { name: /I agree/ }).check()
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()

  await signIn(page, 'supplier')
  await page.goto('/supplier/sample-studio-0/leads')
  const shown = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T00:00:00`))
  await page.getByRole('button', { name: new RegExp(`Photography · .*${shown}`) }).click()
  const detail = page.getByRole('region', { name: 'Lead details' })
  // Phone numbers typed into the notes are masked for suppliers.
  await expect(detail.getByText('Garden party. Text me at [contact removed]')).toBeVisible()
  await detail.getByRole('button', { name: 'Send a proposal' }).click()
  const form = detail.getByRole('form', { name: 'Proposal' })
  await form.getByLabel('Title').fill(`E2E-10 coverage ${test.info().project.name}`)
  await form.getByLabel('Description').fill('Photo coverage')
  await form.getByLabel('Qty').fill('2')
  await form.getByLabel(/Unit price/).fill('7500')
  await expect(form.getByLabel('Proposal total')).toHaveText('₱15,000')
  await form.getByLabel('Valid until').fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10))
  await form.getByRole('button', { name: 'Send proposal' }).click()
  await expect(detail.getByRole('region', { name: 'Your proposal' }).getByText(/Proposal sent · Valid until/)).toBeVisible()
  await expect(detail).not.toContainText('@')
  await expect(detail).not.toContainText('0917 555 0110')

  await signIn(page, 'customer')
  await page.goto('/account/notifications')
  await expect(page.getByRole('listitem').filter({ hasText: 'Sample Studio sent you a proposal for Photography.' }).first()).toBeVisible()
  // Opened from this request's row: the WP-3.4 test below may send the same notice text at the same time.
  await page.goto('/account/event-requests')
  await page.getByRole('listitem').filter({ hasText: shown }).filter({ has: page.getByRole('region', { name: 'Photography proposals' }) })
    .getByRole('link', { name: 'View proposal' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `E2E-10 coverage ${test.info().project.name}` })).toBeVisible()
  await expect(page.getByText('Viewed', { exact: true })).toBeVisible()
  await expect(page.getByText(/Confirm prices and payment directly with the supplier/)).toBeVisible()
  await page.getByRole('button', { name: 'Decline proposal' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/Reason/).fill('We chose another date')
  await dialog.getByRole('button', { name: 'Decline proposal' }).click()
  await expect(page.getByText('You declined this proposal.')).toBeVisible()
  // Totals, validity, expiry, BR-189 and leakage are proven by `php artisan test` (ProposalsApiTest, Phase3LeakageApiTest).
})

/** A one-service photography request on a date unique to this test and browser project; returns the date as the pages show it. */
async function sendPhotographyRequest(page: Page, daysAhead: number): Promise<string> {
  await open(page, 'customer', '/account/event-requests/new')
  await page.getByRole('checkbox', { name: 'Photography' }).check()
  await page.getByLabel(/Event type/).selectOption({ index: 1 })
  const date = new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel(/Event date/).fill(date)
  await page.getByLabel(/Town or city/).selectOption('kabankalan-city')
  await page.getByLabel(/Guests/).fill('60')
  await page.getByRole('checkbox', { name: /I agree/ }).check()
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T00:00:00`))
}

/** Opens the lead for that date in a supplier's Leads tab and returns its detail panel. */
async function openLead(page: Page, role: 'supplier' | 'rival', slug: string, shown: string) {
  await signIn(page, role)
  await page.goto(`/supplier/${slug}/leads`)
  await page.getByRole('button', { name: new RegExp(`Photography · .*${shown}`) }).click()
  return page.getByRole('region', { name: 'Lead details' })
}

async function sendProposal(page: Page, role: 'supplier' | 'rival', slug: string, shown: string, title: string) {
  const detail = await openLead(page, role, slug, shown)
  await detail.getByRole('button', { name: 'Send a proposal' }).click()
  const form = detail.getByRole('form', { name: 'Proposal' })
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Description').fill('Photo coverage')
  await form.getByLabel(/Unit price/).fill('9000')
  await form.getByLabel('Valid until').fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10))
  await form.getByRole('button', { name: 'Send proposal' }).click()
  await expect(detail.getByRole('region', { name: 'Your proposal' }).getByText(/Proposal sent · Valid until/)).toBeVisible()
  await expect(detail.getByRole('region', { name: 'Contact details' })).toHaveCount(0)
}

test('E2E-10 (WP-3.4) customer compares two proposals and accepts one; only that supplier sees the contact, until it backs out; not a booking', async ({ page }) => {
  const project = test.info().project.name
  const shown = await sendPhotographyRequest(page, project === 'phone' ? 48 : 47)
  await sendProposal(page, 'supplier', 'sample-studio-0', shown, `E2E-10 accept ${project}`)
  await sendProposal(page, 'rival', 'rival-studio', shown, `E2E-10 rival ${project}`)

  await signIn(page, 'customer')
  await page.goto('/account/event-requests')
  const row = page.getByRole('listitem').filter({ hasText: shown }).filter({ has: page.getByRole('region', { name: 'Photography proposals' }) })
  const table = row.getByRole('table')
  await expect(table.getByRole('columnheader')).toHaveCount(2)
  await expect(table.getByRole('rowheader')).toHaveText(['Supplier', 'Total', 'Inclusions', 'Not included', 'Free on the date', 'Valid until', 'Status', 'Actions'])
  await expect(table).toContainText('Sample Studio')
  await expect(table).toContainText('Rival Studio')
  await expect(row).not.toContainText(/\bbook/i)
  // Newest first: Rival Studio sent last, so Sample Studio is the second column.
  await table.getByRole('button', { name: 'Accept' }).nth(1).click()
  const dialog = page.getByRole('dialog', { name: "Accept Sample Studio's proposal?" })
  await expect(dialog.getByText('This is not a booking or payment. You and the supplier agree the details directly.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Accept proposal' })).toBeDisabled()
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Accept proposal' }).click()
  await expect(page.getByRole('status').filter({ hasText: "You accepted Sample Studio's proposal. This is not a booking or payment" })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'Accepted', exact: true })).toBeVisible()
  // BR-188 (provisional default): the other photography proposal can no longer be accepted.
  await expect(table.getByRole('button', { name: 'Accept' })).toHaveCount(0)

  const mine = await openLead(page, 'supplier', 'sample-studio-0', shown)
  const card = mine.getByRole('region', { name: 'Contact details' })
  await expect(card.getByText('Test Customer')).toBeVisible()
  await expect(card.getByRole('link', { name: `customer-${project}@example.test` })).toBeVisible()
  await expect(card).toContainText('This is not a booking or payment')
  await expect(mine.getByRole('region', { name: 'Your proposal' }).getByText(/Proposal accepted/)).toBeVisible()

  const theirs = await openLead(page, 'rival', 'rival-studio', shown)
  await expect(theirs.getByRole('region', { name: 'Your proposal' })).toBeVisible()
  await expect(theirs.getByRole('region', { name: 'Contact details' })).toHaveCount(0)
  await expect(theirs).not.toContainText(`customer-${project}@example.test`)
  await expect(theirs).not.toContainText('Test Customer')

  // BR-187 (WP-9.14): the accepted supplier backs out; the customer sees it and can accept the other offer.
  const again = await openLead(page, 'supplier', 'sample-studio-0', shown)
  await again.getByRole('button', { name: 'Withdraw proposal' }).click()
  const warning = page.getByRole('dialog', { name: 'Withdraw from this event?' })
  await expect(warning).toContainText('We tell them at once')
  await page.screenshot({ path: test.info().outputPath('back-out.png') })
  await warning.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await expect(again.getByText('You withdrew your last proposal.')).toBeVisible()
  await expect(again.getByRole('region', { name: 'Contact details' })).toHaveCount(0)
  await signIn(page, 'customer')
  await page.goto('/account/event-requests')
  await expect(table.getByRole('cell', { name: 'Withdrawn by supplier' })).toBeVisible()
  await expect(table.getByRole('button', { name: 'Accept' })).toHaveCount(1)
  // Share my contact, refusals, consent records and leakage are proven by `php artisan test` (ContactShareApiTest, Phase3LeakageApiTest).
})

test('E2E-10 (WP-3.6) customer shares contact without accepting; only that supplier sees it; the proposal page lays out', async ({ page }) => {
  const project = test.info().project.name
  const shown = await sendPhotographyRequest(page, project === 'phone' ? 50 : 49)
  await sendProposal(page, 'supplier', 'sample-studio-0', shown, `E2E-10 share ${project}`)
  await sendProposal(page, 'rival', 'rival-studio', shown, `E2E-10 share rival ${project}`)

  await signIn(page, 'customer')
  await page.goto('/account/event-requests')
  const row = page.getByRole('listitem').filter({ hasText: shown }).filter({ has: page.getByRole('region', { name: 'Photography proposals' }) })
  const table = row.getByRole('table')
  // Newest first: Rival Studio is the first column.
  await table.getByRole('button', { name: 'Share my contact' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Share your contact with Rival Studio?' })
  await expect(dialog.getByText(/You are not accepting a proposal/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Share my contact' })).toBeDisabled()
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Share my contact' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Rival Studio can now see your contact details.' })).toBeVisible()
  // Sharing is not accepting: both proposals can still be accepted.
  await expect(table.getByRole('button', { name: 'Accept' })).toHaveCount(2)

  // Phase 3 layout with proposals present: the comparison scrolls inside its own box, never the page (WP-3.6 fix).
  const pageScrollsSideways = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(await pageScrollsSideways()).toBe(false)
  await row.getByRole('link', { name: 'View proposal' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: `E2E-10 share rival ${project}` })).toBeVisible()
  await expect(page.locator('h1')).toHaveCount(1)
  expect(await pageScrollsSideways()).toBe(false)

  const theirs = await openLead(page, 'rival', 'rival-studio', shown)
  await expect(theirs.getByRole('region', { name: 'Contact details' }).getByRole('link', { name: `customer-${project}@example.test` })).toBeVisible()
  expect(await pageScrollsSideways()).toBe(false) // Leads tab with a proposal and a contact card
  const mine = await openLead(page, 'supplier', 'sample-studio-0', shown)
  await expect(mine.getByRole('region', { name: 'Your proposal' })).toBeVisible()
  await expect(mine.getByRole('region', { name: 'Contact details' })).toHaveCount(0)
  await expect(mine).not.toContainText(`customer-${project}@example.test`)
})

test('E2E-06 (WP-2.1) customer edits settings, downloads their data and deletes the account', async ({ page }) => {
  // A separate fixture customer per browser project, because this test deletes it. Google sign-in itself is proven by `php artisan test`.
  await open(page, 'leaver', '/account')
  await page.getByLabel('Name', { exact: true }).fill('Test Leaver Renamed')
  await page.getByLabel('Mobile number (optional)').fill('09171234567')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download my data' }).click()
  const data = JSON.parse(await readFile((await (await download).path())!, 'utf8'))
  expect(data.account).toMatchObject({ name: 'Test Leaver Renamed', email: expect.stringMatching(/^leaver-.*@example\.test$/) })
  expect(data.profile.mobile_number).toBe('09171234567')
  for (const key of ['interests', 'favorites', 'appreciations', 'inquiries', 'event_requests', 'notifications', 'content_reports', 'contact_shares']) expect(data).toHaveProperty(key)

  await page.getByRole('button', { name: 'Delete my account' }).click()
  await page.getByRole('dialog', { name: 'Delete your account?' }).getByRole('button', { name: 'Delete account' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/account')
  await expect(page).toHaveURL(/\/sign-in\?redirect=/)
})

test('E2E-08 (WP-2.6, WP-2.7) signed-in customer inquiry: both sides exchange messages, the customer sees the status and notifications', async ({ page, context }) => {
  const name = `E2E-08 ${test.info().project.name}`
  await open(page, 'customer', '/suppliers/sample-studio-0')
  await messageButton(page).click()
  const form = page.getByRole('dialog', { name: 'Message Sample Studio' })
  await form.locator('input[name=contact_name]').fill(name)
  await form.locator('input[name=contact_mobile]').fill('09170000008')
  await form.locator('textarea[name=message]').fill('Sample inquiry from a signed-in customer for a debut in July.')
  await form.locator('input[name=consent]').check()
  const messenger = context.waitForEvent('page')
  await form.getByRole('button', { name: 'Send and open Messenger' }).click()
  await (await messenger).close()
  await expect(page.getByText(/with your message filled in|If the message box is empty/)).toBeVisible()

  await signIn(page, 'supplier')
  await page.goto('/supplier/sample-studio-0/inquiries')
  const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) })
  // Rows open one at a time; opening one marks it viewed (subscription audit R8).
  await card.getByRole('button', { name: new RegExp(name) }).click()
  await expect(card.getByText('Viewed', { exact: true })).toBeVisible()
  await card.getByRole('button', { name: 'Mark as responded' }).click()
  await expect(card.getByText('Responded', { exact: true })).toBeVisible()
  const pageScrollsSideways = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  const question = `Is a half-day package fine for you? ${name} ${'x'.repeat(120)}`
  await card.getByRole('button', { name: 'Messages' }).click()
  await card.getByLabel('Write a message').fill(question)
  await card.getByRole('button', { name: 'Send message' }).click()
  await expect(card.getByRole('listitem').filter({ hasText: question })).toBeVisible()
  await expect(card.getByLabel('Write a message')).toHaveValue('')
  expect(await pageScrollsSideways()).toBe(false)

  // The customer opens the notice, which holds no message text, reads the message and answers.
  await signIn(page, 'customer')
  await page.goto('/account/notifications')
  const notice = page.getByRole('listitem').filter({ hasText: 'New message on an inquiry' }).first()
  await expect(notice).not.toContainText('half-day')
  await notice.getByRole('link', { name: 'Open' }).click()
  await expect(page).toHaveURL(/\/account\/inquiries\?inquiry=/)
  const thread = page.getByRole('region', { name: 'Messages with Sample Studio' })
  await expect(thread.getByText(question)).toBeVisible()
  await expect(thread.getByRole('button', { name: 'Report message' })).toHaveCount(1)
  await thread.getByLabel('Write a message').fill(`Yes, half-day is fine. ${name}`)
  await thread.getByRole('button', { name: 'Send message' }).click()
  await expect(thread.getByRole('listitem').filter({ hasText: `Yes, half-day is fine. ${name}` })).toBeVisible() // the list, not the text box
  expect(await pageScrollsSideways()).toBe(false)

  await signIn(page, 'supplier')
  await page.goto('/supplier/sample-studio-0/inquiries')
  await expect(card.getByText('1 unread')).toBeVisible()
  await card.getByRole('button', { name: new RegExp(name) }).click()
  await card.getByRole('button', { name: /Messages \(2\)\s*1 new/ }).click()
  await expect(card.getByText(`Yes, half-day is fine. ${name}`)).toBeVisible()

  // Another supplier's owner cannot reach the thread.
  const threadUrl = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => url.includes('/messages?page=')))
  expect(threadUrl).toBeTruthy()
  await signIn(page, 'rival')
  await page.goto('/')
  expect(await page.evaluate(async (url) => (await fetch(url, { headers: { Accept: 'application/json' } })).status, threadUrl!)).toBe(404)

  await signIn(page, 'customer')
  await page.goto('/account/inquiries')
  await expect(page.getByText('Supplier marked as replied').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /^Notifications, [1-9]\d* unread$/ }).filter({ visible: true })).toBeVisible()
  await page.goto('/account/notifications')
  await expect(page.getByText('Supplier marked your inquiry as replied').first()).toBeVisible()
  await expect(page.getByText('Supplier saw your inquiry').first()).toBeVisible()
})

for (const role of ['guest', 'customer', 'supplier', 'admin'] as Role[]) {
  test(`header fits small phones (${role})`, async ({ page }) => {
    await open(page, role, '/')
    // The guest header shows until the account loads.
    if (role !== 'guest') await expect(page.getByRole('banner').getByRole('link', { name: 'For suppliers' })).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await overflow()).toBeLessThanOrEqual(0)
    // Before the web font loads, the substitute font must fit too (this failed first on Linux).
    await page.route(/\.woff2/, (route) => route.abort())
    await page.setViewportSize({ width: 360, height: 800 })
    await page.reload()
    await expect(page.locator('h1')).toHaveCount(1)
    if (role !== 'guest') await expect(page.getByRole('banner').getByRole('link', { name: 'For suppliers' })).toHaveCount(0)
    expect(await overflow()).toBeLessThanOrEqual(0)
    if (role !== 'customer' && role !== 'supplier') return
    // The notices open inside the screen. A panel past the left edge does not count as overflow.
    await page.getByRole('button', { name: /^Notifications, / }).filter({ visible: true }).click()
    const all = page.getByRole('link', { name: 'See all notifications' })
    for (const width of [320, 360, 390, 412]) {
      await page.setViewportSize({ width, height: 800 })
      // Polled: right after a resize the panel still has its old width.
      await expect.poll(() => all.evaluate((link) => {
        const { left, right } = link.parentElement!.getBoundingClientRect()
        return left >= 0 && right <= window.innerWidth
      }), `notices inside the screen at ${width}`).toBe(true)
    }
  })
}

test('an admin suspends an account, which signs that person out, and reinstates it', async ({ page }) => {
  const name = `Test Suspended ${test.info().project.name}`
  const change = async (action: 'Suspend' | 'Reinstate', reason: string) => {
    await open(page, 'admin', '/admin/users')
    await page.getByLabel('Name or email').fill(name)
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByRole('button', { name: `View ${name}` }).click()
    await page.getByRole('button', { name: `${action} account` }).click()
    await page.getByLabel('Reason').fill(reason)
    await page.getByRole('button', { name: `${action} account` }).click()
  }
  await open(page, 'suspended', '/account')
  await expect(page).toHaveURL(/\/account$/)

  await change('Suspend', 'Browser test: fake inquiries.')
  await expect(page.getByText(`${name} is suspended.`)).toBeVisible()
  await open(page, 'suspended', '/account')
  await expect(page).toHaveURL(/\/sign-in/)

  await change('Reinstate', 'Browser test: resolved.')
  await expect(page.getByText(`${name} is active again.`)).toBeVisible()
})

async function openTemplate(page: Page, name: string) {
  await page.getByLabel('Search templates').fill(name)
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  const dialog = page.getByRole('dialog', { name })
  await expect(dialog.getByRole('img', { name: `${name} with your business details` })).toBeVisible()
  return dialog
}

async function downloadPng(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PNG' }).click()])
  const bytes = await readFile((await file.path())!)
  expect(bytes.subarray(1, 4).toString()).toBe('PNG')
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

test('E2E-14 a Free supplier makes, saves and downloads a free promo, and only previews a premium one', async ({ page }) => {
  test.slow() // two templates, a save and a full-size drawing
  const name = `E2E-14 ${test.info().project.name}`
  await open(page, 'supplier', '/supplier/promo')
  await expect(page).toHaveURL(/\/supplier\/sample-studio\/promo/)
  const free = await openTemplate(page, 'Now booking')
  await free.getByRole('button', { name: 'Use this template' }).click()
  await page.getByLabel('Design name').fill(name)
  await page.getByLabel('Headline').fill('Hello from the browser test')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Design saved.')).toBeVisible()
  expect(await downloadPng(page)).toEqual({ width: 1080, height: 1080 })

  await page.goto('/supplier/sample-studio/promo?view=designs')
  await page.getByRole('button', { name: `Open ${name}` }).click()
  await expect(page.getByLabel('Headline')).toHaveValue('Hello from the browser test')

  await page.goto('/supplier/sample-studio/promo')
  const premium = await openTemplate(page, 'Grand Hall')
  await expect(premium.getByRole('heading', { name: 'This Pro template is included with Pro' })).toBeVisible()
  await expect(premium.getByRole('button', { name: 'Use this template' })).toHaveCount(0)
  await premium.getByRole('button', { name: 'See plans' }).click()
  await expect(page).toHaveURL(/\/supplier\/sample-studio\/plan/)
  await expect(page.getByText('All premium templates in Promo Studio').filter({ visible: true }).first()).toBeVisible()
})

test('E2E-15 a supplier with a paid plan saves and downloads a premium promo', async ({ page }) => {
  await open(page, 'rival', '/supplier/rival-studio/promo')
  const premium = await openTemplate(page, 'Grand Hall')
  await premium.getByRole('button', { name: 'Use this template' }).click()
  await page.getByLabel('Design name').fill(`E2E-15 ${test.info().project.name}`)
  await page.getByText('Add a discount or seasonal promo').click()
  await page.getByLabel('Occasion (optional)').fill('Christmas promo')
  await page.getByLabel('Discount', { exact: true }).fill('20')
  await page.getByRole('button', { name: 'Add discount' }).click()
  await expect(page.getByLabel('Headline')).toHaveValue('Christmas promo: 20% off')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Design saved.')).toBeVisible()
  expect(await downloadPng(page)).toEqual({ width: 1080, height: 1080 })
})

test('E2E-16 the admin duplicates, publishes and unpublishes a promo template', async ({ page }) => {
  // Each browser project copies its own template, so the parallel runs do not meet.
  const source = test.info().project.name === 'phone' ? 'Contact card' : 'Hello there'
  const copy = `${source} copy`
  await open(page, 'admin', '/admin/promo-templates')
  await page.getByLabel('Search').fill(source)
  await page.getByRole('button', { name: `Duplicate ${source}`, exact: true }).click()
  // The draft stays open so pictures can be added.
  await expect(page.getByRole('dialog', { name: 'Edit template' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: `Publish ${copy}`, exact: true }).click()
  await page.getByRole('button', { name: `Unpublish ${copy}`, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Unpublish/ }).click()
  await expect(page.getByRole('button', { name: `Publish ${copy}`, exact: true })).toBeVisible()
})

test('E2E-18 a suspended supplier reads why, asks for a review and reads the answer', async ({ page }) => {
  test.slow() // four sign-ins
  const project = test.info().project.name
  const name = project === 'desktop' ? 'Sample Florals Desktop' : 'Sample Florals Phone'
  const dashboard = `/supplier/reviewed-${project}/dashboard`
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await open(page, 'admin', `/admin/publication-review?status=published&q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: /Inspect/ }).click()
  await page.getByRole('button', { name: 'Suspend', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Reason').fill('The photos show the work of another florist.')
  await page.getByRole('dialog').getByRole('button', { name: 'Suspend', exact: true }).click()
  await expect(page.getByText('Supplier suspended.')).toBeVisible()

  await signIn(page, 'reviewed')
  await page.goto(dashboard)
  const card = page.getByRole('article', { name: 'Your business is suspended' })
  await expect(card).toContainText('The photos show the work of another florist.')
  await card.getByRole('button', { name: 'Ask for a review' }).click()
  await card.getByLabel('Why should we look again?').fill('We made these ourselves and can show the invoices.')
  await fits()
  await card.getByRole('button', { name: 'Send request' }).click()
  await expect(card).toContainText('An admin will look at it again.')

  await signIn(page, 'admin')
  await page.goto('/admin/review-requests')
  await expect(page.getByRole('link', { name: `Open business: ${name}` })).toBeVisible()
  await fits()
  await page.getByRole('button', { name: `Keep decision: ${name}` }).click()
  await page.getByRole('dialog').getByLabel('Answer').fill('Please send the invoices with your next verification.')
  await page.getByRole('dialog').getByRole('button', { name: 'Send answer' }).click()
  await expect(page.getByText('Answer sent. The decision stays.')).toBeVisible()

  await signIn(page, 'reviewed')
  await page.goto(dashboard)
  await expect(card).toContainText('Please send the invoices with your next verification.')
  await expect(card.getByRole('button', { name: 'Ask for a review' })).toHaveCount(0)
})

const pages: [Role, string][] = [
  ['guest', '/'], ['guest', '/?view=suppliers'], ['guest', '/suppliers/sample-studio-0'], ['guest', '/about'], ['guest', '/contact'],
  ['guest', '/terms'], ['guest', '/privacy'], ['supplier', '/supplier/sample-studio'], ['supplier', '/supplier/sample-studio/photos'],
  ['supplier', '/supplier/sample-studio/inquiries'], ['admin', '/admin/publication-review'], ['admin', '/admin/home-hero'], ['admin', '/admin/best-of'], ['admin', '/admin/reports'],
  ['guest', '/sign-in'], ['customer', '/'], ['customer', '/topics?welcome=1'], ['customer', '/account'], ['customer', '/account/saved'],
  ['customer', '/account/inquiries'], ['customer', '/account/event-requests'], ['customer', '/account/event-requests/new'],
  ['admin', '/admin/event-requests'], ['customer', '/account/notifications'], ['supplier', '/supplier/sample-studio-0/leads'], ['guest', '/categories/photography'],
  ['guest', '/locations/kabankalan-city'], ['supplier', '/supplier/sample-studio/dashboard'], ['admin', '/admin/messages'],
  ['admin', '/admin/taxonomy/categories'], ['admin', '/admin/users'], ['supplier', '/supplier/sample-studio/leads'], ['admin', '/admin/kpis'],
  ['supplier', '/supplier/sample-studio/promo'], ['admin', '/admin/promo-templates'], ['admin', '/admin/review-requests'],
  ['admin', '/admin/suppliers'], ['admin', '/admin/inquiries'],
]
for (const [role, path] of pages) {
  test(`layout ${path} (${role}): no sideways scroll, one h1, images have alt text`, async ({ page }) => {
    await open(page, role, path)
    await expect(page.locator('h1')).toHaveCount(1)
    const info = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      missingAlt: document.querySelectorAll('img:not([alt])').length,
    }))
    expect(info).toEqual({ overflow: false, missingAlt: 0 })
  })
}

test('the photo buttons wrap on the narrowest phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await open(page, 'supplier', '/supplier/sample-studio/photos')
  await expect(page.getByRole('button', { name: /^Move to first/ }).first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('E2E-13 a new supplier goes from an empty account to a customer inquiry', async ({ page }) => {
  test.setTimeout(90_000)
  const project = test.info().project.name
  const caterer = project === 'desktop'
  const name = caterer ? 'Sample Kitchen' : 'Sample Pavilion'
  const base = `/supplier/newcomer-${project}`
  await open(page, 'newcomer', '/supplier/welcome')
  await page.getByRole('button', { name: caterer ? 'Catering' : 'Venues' }).click()
  await page.getByRole('button', { name: 'Continue to my profile' }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()

  // One list says what is left; the checklist and the Verified card wait until it is submitted (WP-9.9).
  const golive = page.getByRole('region', { name: 'Go live' })
  await expect(golive.getByRole('group', { name: /^Step \d of \d: / })).toBeVisible()
  // Only what a new business needs (WP-9.12).
  await expect(page.getByRole('navigation', { name: 'Your profile' }).getByRole('link')).toHaveText(['Work', 'Services', 'Verification'])
  await expect(page.getByRole('heading', { name: 'Profile checklist' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Get the Verified badge' })).toHaveCount(0)
  // Both images are uploaded in the form, which stays open on the same step.
  await golive.getByRole('button', { name: 'Photos' }).click()
  await golive.getByRole('checkbox', { name: /I own these images/ }).check()
  await golive.getByLabel('Profile picture', { exact: true }).setInputFiles('public/share-default.png')
  await expect(golive.getByText('Uploaded. It now shows on your profile.')).toHaveCount(1)
  await golive.getByLabel('Cover photo', { exact: true }).setInputFiles('public/share-default.png')
  await expect(golive.getByText('Uploaded. It now shows on your profile.')).toHaveCount(2)
  await expect(golive.getByRole('group', { name: /: Photos$/ })).toBeVisible()
  await expect(golive.getByRole('button', { name: /^Photos.*done$/ })).toBeVisible()
  await page.goto(`${base}/dashboard`)
  await golive.getByRole('button', { name: 'Review' }).click()
  await expect(golive.getByRole('list', { name: 'Your details' }).getByRole('listitem')).toHaveCount(4)
  await expect(page.getByRole('heading', { name: "What's next" })).toHaveCount(0)

  // The last step names what is missing and opens the right step.
  await page.goto(`${base}/verification`)
  await page.getByRole('link', { name: 'Continue the steps to go live' }).click()
  await page.getByRole('button', { name: 'Review' }).click()
  await expect(page.getByRole('button', { name: 'Submit for review' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Add contact' }).click()
  await expect(page.getByRole('group', { name: /: Contact$/ }).getByLabel('Facebook link')).toBeVisible()

  // A link to a section still opens the edit dialog there.
  await page.goto(`${base}?edit=contact`)
  const editor = page.getByRole('dialog', { name: 'Edit profile info' })
  await expect(editor.getByRole('heading', { name: 'Location and contact' })).toBeInViewport()
  await page.reload()
  await expect(editor.getByRole('heading', { name: 'Location and contact' })).toBeInViewport()
  const facebook = editor.getByLabel('Facebook link (required to publish)')
  await editor.getByText('Optional: create a free Page for your business').click()
  await expect(editor.getByRole('link', { name: /Create a Page/ })).toBeVisible()
  await facebook.fill('https://www.facebook.com/share/1AbCdEf/')
  await editor.getByRole('button', { name: 'Save location and contact' }).click()
  await expect(editor.getByText(/^This is a share link/)).toBeVisible()
  await facebook.fill('@samplepage')
  await expect(editor.getByRole('link', { name: 'Test your Messenger link' })).toHaveAttribute('href', 'https://m.me/samplepage')
  await editor.getByRole('button', { name: 'Save location and contact' }).click()
  await expect(editor.getByText('Saved.')).toBeVisible()
  // The dialog fits the screen: nothing is cut off at the side.
  expect(await editor.evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)).toBeLessThanOrEqual(0)
  await editor.getByRole('tab', { name: 'Service areas' }).click()
  await editor.getByRole('checkbox', { name: /Kabankalan/ }).check()
  await editor.getByRole('button', { name: 'Save service areas' }).click()
  await editor.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(new RegExp(`${base}$`))

  // Fields and wording follow the category; an amount may be typed with a comma.
  await page.goto(`${base}/services`)
  await page.getByRole('button', { name: 'Add package' }).click()
  await page.getByLabel('Package name').fill('Sample package')
  await page.getByLabel('Price (₱)').fill('25,000')
  await page.getByLabel('Maximum guests (optional)').fill('150')
  await expect(page.getByRole('heading', { name: caterer ? 'Menu and inclusions' : "What's included" })).toBeVisible()
  await page.getByRole('button', { name: 'Add item' }).click()
  await page.keyboard.type('First item')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Second item')
  await page.getByRole('button', { name: 'Save package' }).click()
  await expect(page.getByText(/From ₱25,000/)).toBeVisible()

  await page.goto(base)
  await page.getByRole('button', { name: 'Submit for review' }).click()
  await expect(golive).toHaveCount(0)
  await page.goto(`${base}/verification`)
  await expect(page.getByText('An admin is checking your profile, usually within one working day. You can keep editing it.')).toBeVisible()

  await signIn(page, 'admin')
  await page.goto('/admin/publication-review')
  await page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: /Inspect/ }).click()
  await page.getByRole('button', { name: 'Publish supplier' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Publish/ }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.goto('/admin/audit-logs')
  await expect(page.getByRole('row').filter({ hasText: name }).first()).toBeVisible()

  await signIn(page, 'guest')
  await page.goto(`/?view=suppliers&q=${caterer ? 'food' : 'venue'}`)
  await page.getByRole('link', { name, exact: true }).click()
  await expect(page.getByText(caterer ? 'Serves up to 150 guests' : 'Up to 150 guests', { exact: true })).toBeVisible()
  await messageButton(page).click()
  await page.getByLabel('Your name *').fill('Sample Guest')
  await page.getByLabel('Mobile number').fill('09171234567')
  await page.getByRole('dialog').getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Send and open Messenger' }).click()
  await expect(page.getByText('Your inquiry is sent')).toBeVisible()

  await signIn(page, 'newcomer')
  await page.goto(`${base}/inquiries`)
  await expect(page.getByText('Sample Guest').first()).toBeVisible()
})

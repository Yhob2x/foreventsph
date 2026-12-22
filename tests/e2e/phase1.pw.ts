import { expect, test, type Page } from '@playwright/test'
import { signIn, stubExternal, type Role } from './support/browser'

// Phase 1 browser checks E2E-01…E2E-05 (DEVELOPMENT_ROADMAP §6) against the real app and synthetic fixtures
// (support/fixtures.php). Google sign-in and uploads are proven server-side by `php artisan test`.

async function open(page: Page, role: Role, path: string) {
  await stubExternal(page)
  await signIn(page, role)
  await page.goto(path)
}

test('E2E-01 a signed-in supplier lands on the profile named after the business', async ({ page }) => {
  await open(page, 'supplier', '/supplier/profile')
  await expect(page).toHaveURL(/\/supplier\/sample-studio$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sample Studio' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Facebook Page (required)' })).toBeVisible()
})

test('E2E-02 services, photos and limits open as tabs inside the profile', async ({ page }) => {
  await open(page, 'supplier', '/supplier/sample-studio')
  await page.getByRole('tab', { name: 'Services' }).click()
  await expect(page).toHaveURL(/\/supplier\/sample-studio\/services$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sample Studio' })).toBeAttached()

  await page.goto('/supplier/portfolio')
  await expect(page).toHaveURL(/\/supplier\/sample-studio\/photos$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Manage photos' })).toBeVisible()
  await expect(page.getByText(/3 of 12/)).toBeVisible()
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
  await page.getByLabel('Search work and suppliers').fill('photographer')
  await page.getByLabel('Search work and suppliers').press('Enter')
  await expect(page).toHaveURL(/\/\?q=photographer$/)
  // Home scrolls without end, so its footer is a bar fixed at the bottom (WP-2.2c).
  await expect(page.getByRole('contentinfo')).toBeInViewport()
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

test('E2E-05 guest sends an inquiry with consent and Messenger opens with the copied message', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page, 'guest', '/suppliers/sample-studio-0')
  await page.getByRole('button', { name: 'Message supplier' }).click()
  const form = page.getByRole('dialog', { name: 'Message Sample Studio' })
  await form.locator('input[name=contact_name]').fill('Sample Customer')
  await form.locator('input[name=contact_mobile]').fill('09170000001')
  await form.locator('textarea[name=message]').fill('Sample inquiry for a wedding in June, about 100 guests.')
  await form.locator('input[name=consent]').check()

  const messenger = context.waitForEvent('page')
  await form.getByRole('button', { name: 'Save and open Messenger' }).click()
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
  await expect(page).toHaveURL(/\/\?feed=all$/)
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

  await page.getByLabel('Account menu').click()
  await page.getByRole('link', { name: 'Saved' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Saved' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Sample Studio/ }).first()).toBeVisible()
  // WP-2.6: inquiry history opens from the same menu.
  await page.getByLabel('Account menu').click()
  await page.getByRole('link', { name: 'Inquiries' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Inquiries' })).toBeVisible()
})

test('E2E-07 (WP-2.5) customer sends a multi-category event request and sees it received in Account', async ({ page }) => {
  await open(page, 'customer', '/account/event-requests/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Plan an event' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Catering' }).check()
  await page.getByRole('checkbox', { name: 'Photography' }).check()
  await page.getByLabel(/Event type/).selectOption({ index: 1 })
  const date = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel(/Event date/).fill(date)
  await page.getByLabel(/Town or city/).selectOption('kabankalan-city')
  await page.getByLabel(/Guests/).fill('100')
  await page.getByRole('checkbox', { name: /I agree/ }).check()
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()
  await expect(page.getByText("Suppliers can't see it yet; our team may follow up.")).toBeVisible()
  await page.getByRole('link', { name: 'View your requests' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Event requests' })).toBeVisible()
  await expect(page.getByText('Request received').first()).toBeVisible()
  // Expiry after the event date is proven by `php artisan test` (EventRequestsApiTest).
})

const pages: [Role, string][] = [
  ['guest', '/'], ['guest', '/?view=suppliers'], ['guest', '/suppliers/sample-studio-0'], ['guest', '/about'], ['guest', '/contact'],
  ['guest', '/terms'], ['guest', '/privacy'], ['supplier', '/supplier/sample-studio'], ['supplier', '/supplier/sample-studio/photos'],
  ['supplier', '/supplier/sample-studio/inquiries'], ['admin', '/admin/publication-review'], ['admin', '/admin/best-of'], ['admin', '/admin/reports'],
  ['guest', '/sign-in'], ['customer', '/'], ['customer', '/topics?welcome=1'], ['customer', '/account'], ['customer', '/account/saved'],
  ['customer', '/account/inquiries'], ['customer', '/account/event-requests'], ['customer', '/account/event-requests/new'],
  ['admin', '/admin/event-requests'],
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

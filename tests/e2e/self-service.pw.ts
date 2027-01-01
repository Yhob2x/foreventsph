import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// WP-9.20: what a supplier does without an admin, and what customers and admins see of it.
test('E2E-31 a supplier marks a date and pauses the profile; customers see both at once', async ({ page }) => {
  const { name: project } = test.info().project
  const slug = `breaks-${project}`
  const name = `Sample Breaks ${project}`
  const year = new Date().getFullYear() + 1
  await stubExternal(page)
  const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await signIn(page, 'pauser')
  await page.goto(`/supplier/${slug}/services`)
  await page.getByLabel('From').fill(`${year}-06-10`)
  await page.getByLabel('To (optional)').fill(`${year}-06-12`)
  await page.getByRole('button', { name: 'Mark as not available' }).click()
  await expect(page.getByRole('button', { name: `Open June 10, ${year} to June 12, ${year} again` })).toBeVisible()
  await noSideScroll()

  // A search for that date leaves the business out; another date keeps it.
  await signIn(page, 'guest')
  const search = (date: string) => page.goto(`/?view=suppliers&category=hair-makeup&date=${date}`)
  // Results only: once desktop and phone both marked the date nothing matches, and "Without your other filters" names them again.
  const card = page.locator('main h3:not([aria-labelledby="alternatives-heading"] h3)').filter({ hasText: name })
  await search(`${year}-06-13`)
  await expect(card).toBeVisible()
  await search(`${year}-06-11`)
  await expect(page.getByRole('status').filter({ hasText: /^\d+ suppliers? found$/ })).toBeVisible()
  await expect(card).toHaveCount(0)

  // Asking about it is still possible, with the answer said first.
  await page.goto(`/suppliers/${slug}`)
  await page.getByRole('button', { name: /message|inquir/i }).first().click()
  await page.getByLabel(/^Event date/).fill(`${year}-06-11`)
  await expect(page.getByText(`${name} marked this date as not available.`, { exact: false })).toBeVisible()
  await noSideScroll()

  // Paused: gone for customers, and back without an admin.
  await signIn(page, 'pauser')
  await page.goto(`/supplier/${slug}?edit=pause`)
  await page.getByRole('button', { name: 'Pause my profile' }).click()
  await page.getByRole('button', { name: 'Pause it' }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Put my profile back online' })).toBeVisible()
  expect((await page.request.get(`/suppliers/${slug}`)).status()).toBe(404)
  await page.goto(`/supplier/${slug}/dashboard`)
  await expect(page.getByRole('heading', { name: 'Your profile is paused' })).toBeVisible()
  await noSideScroll()
  await page.getByRole('button', { name: 'Put my profile back online' }).click()
  await expect(page.getByRole('heading', { name: 'Your profile is paused' })).toHaveCount(0)
  expect((await page.request.get(`/suppliers/${slug}`)).status()).toBe(200)
})

test('E2E-33 Home shows new suppliers in a row that stays inside the page', async ({ page }) => {
  await stubExternal(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'New on foreventsPh', level: 2 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'New on foreventsPh' }).getByRole('link', { name: /^S?\s*Sample/ }).first()).toBeVisible()
  // The owner's hero photos may push the work below the first screen (WP-9.38); one press leads to the photos.
  await page.getByRole('link', { name: 'Explore work' }).click()
  await expect(page.getByRole('heading', { name: 'Latest work' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('link', { name: 'See all new suppliers' }).click()
  await expect(page).toHaveURL(/sort=newest&view=suppliers/)
})

test('E2E-32 the admin overview says what needs a person', async ({ page }) => {
  await signIn(page, 'admin')
  await page.goto('/admin')
  // No scheduler runs here, so the page has to say it.
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible()
  await expect(page.getByText('Scheduled tasks have not run yet')).toBeVisible()
  await page.goto('/admin/publication-review')
  await expect(page.getByRole('heading', { name: 'Automatic publishing is off' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('E2E-34 an admin changes the home hero, and guests see it', async ({ page, browser }) => {
  // Both projects share one database; the page itself is checked on phones in phase1.pw.ts.
  test.skip(test.info().project.name === 'phone', 'changes a shared setting')
  await signIn(page, 'admin')
  await page.goto('/admin/home-hero')
  const planner = page.getByRole('group', { name: 'Event planner', exact: true })
  await planner.getByLabel('Headline', { exact: true }).fill('Plan every detail')
  await page.getByRole('button', { name: 'Save slides' }).click()
  await expect(page.getByText('The Home page is updated.')).toBeVisible()

  const guest = await browser.newPage()
  await stubExternal(guest)
  await guest.goto('/')
  await guest.getByRole('button', { name: 'Show slide 3: Event planner' }).click()
  await expect(guest.getByRole('heading', { name: 'Plan every detail in one place.' })).toBeInViewport()
  await expect(guest.getByRole('link', { name: 'See the planner' })).toBeInViewport()
  // A slide still on its way in counts as in view: Next goes on from the one marked current.
  await expect(guest.getByRole('button', { name: 'Show slide 3: Event planner' })).toHaveAttribute('aria-current', 'true')
  // Round to the first slide again.
  await guest.getByRole('button', { name: 'Next slide' }).click()
  await expect(guest.getByRole('link', { name: 'Explore work' })).toBeInViewport()
  await guest.close()
})

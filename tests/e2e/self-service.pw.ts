import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// WP-9.20: what a supplier does without an admin, and what customers and admins see of it.
test('E2E-31 a supplier keeps a calendar and pauses the profile; customers see both at once', async ({ page }) => {
  const { name: project } = test.info().project
  const slug = `breaks-${project}`
  const name = `Sample Breaks ${project}`
  const year = new Date().getFullYear() + 1
  await stubExternal(page)
  const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  const shot = async (title: string) => {
    if (process.env.AVAILABILITY_SHOTS) await page.screenshot({ path: `${process.env.AVAILABILITY_SHOTS}/${title}-${project}.png`, fullPage: true })
  }

  await signIn(page, 'pauser')
  await page.goto(`/supplier/${slug}/calendar`)
  const month = async (name: string) => {
    await page.getByLabel('Year').selectOption(String(year))
    await page.getByLabel('Month', { exact: true }).selectOption(name)
  }
  const day = (number: number) => page.getByRole('button', { name: new RegExp(`June ${number}, ${year}`) })
  const set = (status: string) => page.getByRole('group', { name: 'Set to' }).getByRole('button', { name: status, exact: true }).click()
  await month('June')
  for (const number of [10, 11, 12]) await day(number).click()
  await set('Unavailable')
  await page.getByRole('dialog', { name: 'Set 3 dates to unavailable?' }).getByRole('button', { name: 'Save dates' }).click()
  await expect(day(11)).toHaveAccessibleName(/Unavailable$/)
  await day(14).click()
  await page.locator('summary', { hasText: 'Private note' }).click()
  await page.getByLabel('Private note (optional)').fill('Reyes wedding, morning only')
  await shot('supplier-date')
  await set('Limited')
  await expect(day(14)).toHaveAccessibleName(/Limited availability, has a note$/)
  // Every weekend of the month: the saved dates in it are not overwritten without a question.
  await page.getByText('Choose many dates').click()
  await page.getByLabel('First date').fill(`${year}-06-01`)
  await page.getByLabel('Last date').fill(`${year}-06-30`)
  await page.getByRole('button', { name: 'Weekends' }).click()
  await shot('supplier-many-dates')
  await page.getByRole('button', { name: /^Choose \d+ dates$/ }).click()
  await set('Available')
  await shot('supplier-confirm')
  await page.getByRole('dialog').getByRole('button', { name: 'Save dates' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await day(14).click()
  await set('Limited')
  await expect(day(14)).toHaveAccessibleName(/Limited availability/)
  await page.reload()
  await month('June')
  await expect(day(11)).toHaveAccessibleName(/Unavailable/)
  await shot('supplier-calendar')
  await noSideScroll()
  // WP-9.51: two events a day. One booking leaves one place, the second fills the date.
  await page.getByText('Do you take more than one event a day?').click()
  await page.getByLabel('Events per day').fill('2')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Events per day: up to 2')).toBeVisible()
  await day(20).click()
  await page.getByRole('button', { name: 'Add one booking' }).click()
  await expect(day(20)).toHaveAccessibleName(/Limited availability, 1 of 2 booked$/)
  await page.getByRole('button', { name: 'Add one booking' }).click()
  await expect(day(20)).toHaveAccessibleName(/Unavailable, 2 of 2 booked$/)
  await shot('supplier-bookings')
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

  // By hand, from Home: the date, then only suppliers of one status.
  await page.goto('/')
  await page.getByRole('link', { name: 'Find who is free on your date' }).click()
  const form = page.getByRole('form', { name: 'Search by event date' })
  await expect(form.getByRole('option', { name: 'Hair' , exact: false }).first()).toBeAttached()
  await form.getByLabel('Supplier').selectOption('hair-makeup')
  await form.getByLabel('Event date').fill(`${year}-06-14`)
  await form.getByRole('button', { name: 'Check date' }).click()
  const result = page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
  await expect(result.getByText('Limited availability')).toBeVisible()
  await shot('customer-results')
  const status = page.getByRole('navigation', { name: 'Availability' })
  await status.getByRole('link', { name: 'Available', exact: true }).click()
  await expect(result).toHaveCount(0)
  await status.getByRole('link', { name: 'Limited', exact: true }).click()
  await expect(result).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Reyes')
  await search(`${year}-06-11&availability=all`)
  await expect(result.getByText('Unavailable')).toBeVisible()
  await noSideScroll()
  await shot('customer-unavailable')
  // The message starts with the searched date.
  await result.getByRole('button', { name: `Message ${name}` }).click()
  await expect(page.getByLabel(/^Event date/)).toHaveValue(`${year}-06-11`)
  await page.waitForTimeout(process.env.AVAILABILITY_SHOTS ? 400 : 0) // the dialog fades in
  await shot('customer-message')

  // The same calendar on the profile: statuses only, and a pressed date starts a message (WP-9.51).
  await page.goto(`/suppliers/${slug}`)
  await page.getByRole('tab', { name: 'Calendar' }).click()
  await month('June')
  await expect(day(20)).toHaveAccessibleName(/, Unavailable$/)
  await expect(day(13)).toHaveAccessibleName(/, Not confirmed$/)
  await expect(page.locator('body')).not.toContainText(/Reyes|booked/)
  await noSideScroll()
  await shot('customer-calendar')
  await day(14).click()
  await expect(page.getByLabel(/^Event date/)).toHaveValue(`${year}-06-14`)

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

import { expect, type Page } from '@playwright/test'
import { signIn, stubExternal, test, type Role } from './support/browser'

// E2E-24 (WP-9.8): search from the box to a counted profile visit, against the real app and synthetic fixtures.

async function open(page: Page, role: Role, path: string) {
  await stubExternal(page)
  await signIn(page, role)
  await page.goto(path)
}
const box = (page: Page) => page.getByRole('combobox', { name: 'Search work and suppliers' })
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

test('E2E-24 a misspelled search finds photographers, says so, keeps the filters and counts the visit', async ({ page }) => {
  await open(page, 'guest', '/?view=suppliers&verified=1')
  await box(page).fill('photograpy')
  await box(page).press('Enter')
  await expect(page.getByText('Showing results for photography')).toBeVisible()
  await expect(page).toHaveURL(/verified=1/)
  await expect(page.getByRole('button', { name: 'Remove filter: Verified' })).toBeVisible()
  await expect(page.locator('main').getByRole('link', { name: 'Rival Studio' }).first()).toBeVisible()
  await expect(page.getByText('Hidden Draft')).toHaveCount(0)
  await noSideScroll(page)

  const visit = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/suppliers/rival-studio/views'))
  await page.locator('main').getByRole('link', { name: 'Rival Studio' }).first().click()
  const request = await visit
  expect(request.postDataJSON().search).toMatch(/^[0-9a-z]{26}$/i)
  expect((await request.response())!.ok()).toBe(true)

  await page.goBack()
  await page.getByRole('link', { name: 'photograpy' }).click()
  await expect(page).toHaveURL(/exact=1/)
  await expect(page.getByText('Showing results for')).toHaveCount(0)
})

test('E2E-24 suggestions open with the keyboard and by tapping, and stay on the screen', async ({ page }) => {
  await open(page, 'guest', '/')
  await box(page).pressSequentially('rival')
  const option = page.getByRole('option', { name: /Rival Studio/ })
  await expect(option).toBeVisible()
  const place = (await page.getByRole('listbox').boundingBox())!
  expect(place.x).toBeGreaterThanOrEqual(0)
  expect(place.x + place.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  // Not covered by anything: a real click reaches it.
  await option.click()
  await expect(page).toHaveURL(/\/suppliers\/rival-studio$/)

  await page.goto('/')
  await box(page).pressSequentially('photog')
  await expect(page.getByRole('option', { name: 'Photography' })).toBeVisible()
  await box(page).press('ArrowDown')
  await expect(page.locator('[role=option][aria-selected=true]')).toHaveCount(1)
  await box(page).press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(box(page)).toHaveValue('photog')
})

test('E2E-24 nothing found leads on, on a slow network too', async ({ page }) => {
  await page.route('**/api/v1/search/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue().catch(() => {})
  })
  await open(page, 'guest', '/?view=suppliers')
  await box(page).fill('videographer')
  await box(page).press('Enter') // before any suggestion arrived
  await expect(page.getByRole('heading', { name: 'No suppliers found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Clear search and filters' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Explore related categories' }).getByRole('link', { name: 'Photography' }).click()
  await expect(page).toHaveURL(/category=photography/)
  await expect(page.locator('main').getByRole('link', { name: 'Rival Studio' }).first()).toBeVisible()
  await noSideScroll(page)
})

test('E2E-24 an admin teaches a word, and the next search understands it', async ({ page }) => {
  const word = `litratuhan${test.info().project.name}`
  await open(page, 'admin', '/admin/search')
  await expect(page.getByRole('heading', { level: 1, name: 'Search report' })).toBeVisible()
  await expect(page.getByText('Searches without results')).toBeVisible()
  await noSideScroll(page)
  await page.goto(`/admin/search-words?add=${word}`)
  await page.getByLabel('Meaning').fill('Photography')
  await page.getByRole('dialog').getByRole('button', { name: 'Add search word' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByLabel('Find a word').fill(word)
  await expect(page.getByRole('rowheader', { name: word })).toBeVisible()
  await noSideScroll(page)
  await page.goto(`/?view=suppliers&q=${word}`)
  await expect(page.locator('main').getByRole('link', { name: 'Rival Studio' }).first()).toBeVisible()
})

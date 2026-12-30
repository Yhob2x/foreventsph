import { expect, type Page } from '@playwright/test'
import { signIn, stubExternal, type Role, test } from './support/browser'

// Loading, empty and failure states (UI_UX_GUIDELINES §14): shapes show while data loads, never stay, and do not move the page.

const slow = (page: Page, url = '**/api/v1/**', ms = 400, after?: Promise<void>) => page.route(url, async (route) => {
  await after
  await new Promise((resolve) => setTimeout(resolve, ms))
  await route.continue().catch(() => {}) // the page may have moved on
})
const shapes = (page: Page) => page.locator('main .skeleton:visible')
const s = '/supplier/sample-studio-0'

const PAGES: [Role, string][] = [
  ['guest', '/'], ['guest', '/?view=suppliers'], ['guest', '/suppliers/sample-studio-0'],
  ['customer', '/account'], ['customer', '/account/inquiries'], ['customer', '/account/event-requests/new'],
  ['supplier', `${s}/dashboard`], ['supplier', `${s}/photos`], ['supplier', `${s}/inquiries`], ['supplier', `${s}/recognition`],
  ['admin', '/admin/payments'], ['admin', '/admin/rankings'], ['admin', '/admin/users'], ['admin', '/admin/kpis'],
]
for (const [role, path] of PAGES) {
  test(`slow network: ${role} ${path} shows shapes, then content that does not jump`, async ({ page }) => {
    await stubExternal(page)
    await signIn(page, role)
    // Answers wait until the shapes were seen: on a busy machine a fixed delay can be over before goto returns.
    let seen = () => {}
    const shapesSeen = new Promise<void>((resolve) => { seen = resolve })
    await slow(page, undefined, undefined, shapesSeen)
    await page.addInitScript(() => {
      const w = window as unknown as { cls: number }
      w.cls = 0
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) w.cls += entry.value
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto(path)
    await expect(shapes(page).first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    seen()
    await expect(shapes(page)).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    await expect(shapes(page)).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.1) // "good" in Core Web Vitals
  })
}

const FAILING: [Role, string, string][] = [
  ['guest', '/', '**/api/v1/portfolio*'],
  ['guest', '/?view=suppliers', '**/api/v1/suppliers?*'],
  ['customer', '/account/inquiries', '**/api/v1/me/inquiries*'],
  ['customer', '/account/event-requests/new', '**/api/v1/event-types*'],
  ['supplier', `${s}/inquiries`, '**/api/v1/supplier/**/inquiries*'],
  ['admin', '/admin/payments', '**/api/v1/admin/payments*'],
]
for (const [role, path, api] of FAILING) {
  test(`failed request: ${role} ${path} says so and loads on Try again`, async ({ page }) => {
    await stubExternal(page)
    await signIn(page, role)
    await page.route(api, (route) => route.fulfill({ status: 500, json: { message: 'Server error.' } }))
    await page.goto(path)
    const retry = page.locator('main').getByRole('button', { name: 'Try again' })
    await expect(retry.first()).toBeVisible()
    await expect(shapes(page)).toHaveCount(0)
    await page.unroute(api)
    await retry.first().click()
    await expect(page.locator('main').getByRole('alert')).toHaveCount(0)
    await expect(shapes(page)).toHaveCount(0)
  })
}

test('a new sort keeps the results on screen until the next ones arrive', async ({ page }) => {
  await stubExternal(page)
  await page.goto('/?view=suppliers')
  const results = page.getByText(/suppliers? found/)
  await expect(results).toBeVisible()
  await slow(page, '**/api/v1/suppliers?*', 1000)
  await page.getByRole('combobox', { name: 'Sort' }).click()
  await page.getByRole('option', { name: 'Price: low to high' }).click()
  await expect(page.locator('main [aria-busy=true]')).toBeVisible()
  await expect(results).toBeVisible()
  await expect(shapes(page)).toHaveCount(0)
  await expect(page.locator('main [aria-busy=true]')).toHaveCount(0)
})

test('a photo that cannot load shows a quiet block with its description', async ({ page }) => {
  await page.route('**/storage/suppliers/**', (route) => route.fulfill({ status: 404 }))
  await page.goto('/')
  await expect(page.locator('main [data-slot=image-failed]').first()).toBeVisible()
})

test('shapes stand still for people who prefer reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await stubExternal(page)
  await slow(page, '**/api/v1/**', 1500)
  await page.goto('/')
  expect(await shapes(page).first().evaluate((el) => getComputedStyle(el).animationIterationCount)).toBe('1')
})

test('scripts that never arrive leave the bar and a way to reload', async ({ page }) => {
  await page.route('**/build/assets/*.js', (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('.boot')).toContainText('foreventsPh')
  const late = page.getByText('This is taking longer than usual.')
  await expect(late).toBeHidden()
  await expect(late).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('link', { name: 'reload the page' })).toBeVisible()
})

// PageController names each page's first API requests in the HTML; a page that asks for another address would load both.
for (const path of ['/', '/categories/photography', '/locations/kabankalan-city']) {
  test(`early requests on ${path} are the ones the page uses`, async ({ page }) => {
    await stubExternal(page)
    const asked: string[] = []
    page.on('request', (r) => { if (r.url().includes('/api/v1/')) asked.push(r.url()) })
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const early = await page.locator('link[rel="preload"][as="fetch"]').evaluateAll((links) => links.map((l) => (l as HTMLLinkElement).href))
    expect(early.length).toBeGreaterThan(0)
    for (const url of early) expect(asked.filter((u) => u === url)).toHaveLength(1)
    const feeds = asked.filter((u) => u.includes('/portfolio?') && !u.includes('cursor='))
    expect(feeds.sort()).toEqual(early.filter((u) => u.includes('/portfolio?')).sort())
  })
}

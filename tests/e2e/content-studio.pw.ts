import { expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { signIn, stubExternal, test } from './support/browser'

/** For looking at the pages by eye: set CONTENT_SHOTS to a folder. Also: nothing makes the page scroll sideways. */
async function look(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0)
  if (process.env.CONTENT_SHOTS) await page.screenshot({ path: `${process.env.CONTENT_SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true })
}
const daysAgo = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(Date.now() - days * 86_400_000))
/** The pictures in sight are loaded and drawn, not only placed. */
async function drawn(page: Page, selector: string) {
  await expect.poll(() => page.locator(selector).evaluateAll((all) => all.length > 0 && all.filter((img) => img.getBoundingClientRect().top < window.innerHeight).every((img) => (img as HTMLImageElement).naturalWidth > 0)), { timeout: 30_000 }).toBe(true)
  await page.waitForTimeout(300) // the fade
}
/** Width and height from the header of a PNG file. */
const pngSize = (file: Buffer) => [file.readUInt32BE(16), file.readUInt32BE(20)]

// E2E-30 (WP-9.19): an owner agrees to be shown; an admin makes a ranking from recorded views, edits it, approves it, downloads it and records where it was posted.
test('E2E-30 a post is made from recorded data, approved, downloaded and recorded', async ({ page }, { project }) => {
  test.slow()
  page.setDefaultTimeout(20_000)
  await stubExternal(page)
  await signIn(page, 'trier')
  await page.goto(`/supplier/trial-${project.name}/recognition`)
  const agree = page.getByRole('checkbox', { name: /foreventsPh may show my business/ })
  await agree.click()
  await expect(page.getByText(/^You agreed on/)).toBeVisible()
  await look(page, '0-consent')

  await signIn(page, 'admin')
  await page.goto('/admin/content')
  await expect(page.getByRole('heading', { name: 'Content Studio' })).toBeVisible()
  await expect(page.getByText('Ready to publish').first()).toBeVisible()
  await page.getByRole('link', { name: 'Supplier ranking' }).click()

  // Nobody was viewed in the last 30 days: no list is made up.
  await expect(page.getByText(/Not enough recorded activity for this list/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Make the post' })).toBeDisabled()
  await look(page, '1-not-enough')
  await page.getByLabel('Period').selectOption({ label: 'Choose dates' })
  await page.getByLabel('First day').fill(daysAgo(50))
  await page.getByLabel('Last day').fill(daysAgo(35))
  await expect(page.getByRole('button', { name: /^Leave out / })).toHaveCount(5)
  const first = (await page.getByRole('button', { name: /^Leave out / }).first().getAttribute('aria-label'))!.replace('Leave out ', '')
  await page.getByRole('button', { name: `Leave out ${first}` }).click()
  await page.getByLabel('Reason').fill('Synthetic reason of the test')
  await page.getByRole('dialog').getByRole('button', { name: 'Leave out' }).click()
  await expect(page.getByText(`Left out: ${first}. Synthetic reason of the test`)).toBeVisible()
  await page.getByText('How this was counted').click()
  await expect(page.getByText('Sum of daily profile views in the period.', { exact: false }).last()).toBeVisible()
  await look(page, '2-data')
  await page.getByRole('button', { name: 'Make the post' }).click()

  const title = `Synthetic ranking ${project.name}`
  await page.getByLabel('Name in the library').fill(title)
  await expect(page.getByRole('img', { name: /^Preview: / })).toBeVisible()
  await page.getByLabel(/^Headline/).fill('The best suppliers in town')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('"best" is a claim foreventsPh cannot prove.', { exact: false })).toBeVisible()
  await page.getByLabel(/^Headline/).fill('Most viewed suppliers')
  await page.getByText('Charcoal', { exact: true }).click()
  // Waits for the new drawing itself: "Drawing your preview…" can be gone before a slow computer looks for it.
  const newPreview = page.waitForResponse((response) => response.url().endsWith('/preview') && !!response.request().postData()?.includes('"portrait"'))
  await page.getByText('Portrait', { exact: true }).click()
  expect((await newPreview).ok()).toBe(true)
  await expect(page.getByText('Preview ready')).toBeAttached()
  await look(page, '3-editor')
  await page.getByRole('button', { name: 'Send for review' }).click()
  await expect(page.getByText('In review', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Approve' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click()

  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeVisible({ timeout: 45_000 })
  for (const [shape, size] of [['Portrait', [1080, 1350]], ['Square', [1080, 1080]], ['Landscape', [1200, 630]], ['Story', [1080, 1920]]] as const) {
    await page.getByText(shape, { exact: true }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download PNG' }).click()
    expect((await download).suggestedFilename()).toBe(`synthetic-ranking-${project.name}-${shape.toLowerCase()}.png`)
    expect(pngSize(await readFile(await (await download).path()))).toEqual(size)
    if (process.env.CONTENT_SHOTS) await (await download).saveAs(`${process.env.CONTENT_SHOTS}/${project.name}-file-${shape}.png`)
    await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled()
  }
  await page.getByLabel('Link of the Facebook post (optional)').fill('https://www.facebook.com/example/posts/1')
  await page.getByRole('button', { name: 'Record as published' }).click()
  await expect(page.getByRole('link', { name: 'Open post' })).toHaveAttribute('href', 'https://www.facebook.com/example/posts/1')
  await look(page, '4-published')

  await page.goto(`/admin/content/library?q=${encodeURIComponent(title)}`)
  await expect(page.getByRole('row', { name: new RegExp(title) })).toContainText('Published')
  await drawn(page, 'main table img')
  await look(page, '5-library')
  await page.goto('/admin/content/templates')
  if (process.env.CONTENT_SHOTS) await page.setViewportSize({ width: page.viewportSize()!.width, height: 6000 })
  await drawn(page, 'main li img')
  await look(page, '6-templates')
  if (process.env.CONTENT_SHOTS) await page.setViewportSize(project.use.viewport!)
  await page.goto('/admin/content')
  await expect(page.getByRole('row', { name: new RegExp(title) })).toBeVisible()
  await drawn(page, 'main table img')
  await look(page, '7-overview')
})

import { test } from '@playwright/test'
import { mockApi } from './support/mock-api'
const open = async (page: any, role: any, path: string) => { await mockApi(page, role); await page.goto(path) }
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })
test('probe', async ({ page }) => {
  await open(page, 'guest', '/?view=suppliers')
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 500 })
  const probe = () => page.evaluate(() => ({ sw: window.innerWidth - document.documentElement.clientWidth, body: getComputedStyle(document.body).marginRight, pr: getComputedStyle(document.body).paddingRight, lock: document.body.getAttribute('data-scroll-locked'), sh: document.documentElement.scrollHeight, style: document.body.getAttribute('style'), ov: getComputedStyle(document.body).overflow }))
  console.log('before', JSON.stringify(await probe()))
  await page.getByRole('combobox', { name: 'Sort' }).click()
  await page.waitForTimeout(300)
  console.log('after', JSON.stringify(await probe()))
  await page.screenshot({ path: 'test-results/probe.png' })
})

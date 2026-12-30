import { expect, test } from '@playwright/test'

// WP-9.27: an album opens as a window over the profile with all its photos, which scroll inside it; a photo opens above it.
test('an album opens as a masonry window, and Back closes one layer at a time', async ({ page }, info) => {
  const project = info.project.name
  // The fixtures have no image files; plain coloured pictures of different heights stand in for them.
  await page.route(/\/portfolio\/[^/]+\/\w+\.webp/, (route) => {
    const seed = [...route.request().url().split('/').at(-2)!].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7)
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${[1000, 600, 800][seed % 3]}"><rect width="100%" height="100%" fill="hsl(${seed % 360} 40% 60%)"/></svg>`,
    })
  })
  await page.goto('/suppliers')
  await page.goto(`/suppliers/whole-event-${project}`)
  const card = page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: /Whole event/ })
  await card.click()

  const album = page.getByRole('dialog', { name: `All photos in Whole event ${project}` })
  const tiles = album.getByRole('button', { name: 'Sample photo' })
  await expect(tiles).toHaveCount(12)
  const columns = new Set(await tiles.evaluateAll((all) => all.map((tile) => Math.round(tile.getBoundingClientRect().left))))
  expect(columns.size).toBe(project === 'phone' ? 2 : 4)
  expect(await album.evaluate((el) => [el.scrollWidth <= el.clientWidth, el.scrollHeight > el.clientHeight])).toEqual([true, true])
  // A window, not a page: the profile stays visible around it, and pressing there closes it.
  const box = (await album.boundingBox())!
  const view = page.viewportSize()!
  expect(box.x).toBeGreaterThan(0)
  expect(box.x + box.width).toBeLessThan(view.width)
  expect(box.y).toBeGreaterThan(0)
  expect(box.y + box.height).toBeLessThan(view.height)
  await page.mouse.click(2, 2)
  await expect(album).toHaveCount(0)
  await expect(card).toBeFocused()
  await card.click()
  await expect(tiles).toHaveCount(12)
  await page.waitForTimeout(300) // the fade
  await info.attach('album', { body: await page.screenshot(), contentType: 'image/png' })

  await album.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  const scrolled = await album.evaluate((el) => el.scrollTop)
  expect(scrolled).toBeGreaterThan(0)
  await tiles.last().click()
  const viewer = page.getByRole('dialog', { name: `Whole event ${project} by Sample Organizer ${project}` })
  await expect(viewer.getByText('12 of 12')).toBeVisible()
  await page.goBack()
  await expect(viewer).toHaveCount(0)
  expect(await album.evaluate((el) => el.scrollTop)).toBe(scrolled)
  await page.goBack()
  await expect(album).toHaveCount(0)
  await expect(card).toBeVisible()

  // Closed with Escape: no history entry stays behind, so one Back leaves the profile.
  await card.click()
  await album.getByRole('heading').click() // no button: Escape must still work after it
  await page.keyboard.press('Escape')
  await expect(album).toHaveCount(0)
  await card.click()
  await tiles.first().click()
  await expect(viewer).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(card).toBeFocused()
  await page.goBack()
  await expect(page).not.toHaveURL(/whole-event/)
})

test('Explore shows an album as one card, which opens the album over the feed', async ({ page }, info) => {
  const project = info.project.name
  await page.goto(`/?q=${encodeURIComponent(`Sample Organizer ${project}`)}`)
  // The search also finds the other project's organizer.
  const card = page.getByRole('article').filter({ hasText: `Sample Organizer ${project}` }).getByRole('link', { name: /Sample photo/ })
  await expect(card).toHaveCount(1)
  await expect(card.getByRole('img', { name: 'Album, 12 photos' })).toBeVisible()
  await card.click()
  const album = page.getByRole('dialog', { name: `All photos in Whole event ${project}` })
  await expect(album.getByRole('button', { name: 'Sample photo' })).toHaveCount(12)
  await page.goBack()
  await expect(album).toHaveCount(0)
  await expect(card).toBeVisible()
})

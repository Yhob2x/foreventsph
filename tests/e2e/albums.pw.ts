import { expect, test } from '@playwright/test'

// WP-9.27: an album opens over the profile with all its photos, which scroll inside it; a photo opens above it.
test('an album opens with all its photos, and Back closes one layer at a time', async ({ page }, info) => {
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
  // Polled: the columns settle once the pictures are in, because the fixtures have no stored sizes.
  await expect.poll(() => tiles.evaluateAll((all) => new Set(all.map((tile) => Math.round(tile.getBoundingClientRect().left))).size)).toBe(project === 'phone' ? 2 : 4)
  await expect.poll(() => album.evaluate((el) => [el.scrollWidth <= el.clientWidth, el.scrollHeight > el.clientHeight])).toEqual([true, true])
  // The dark area beside the photos closes it.
  await page.mouse.click(2, 300)
  await expect(album).toHaveCount(0)
  await expect(card).toBeFocused()
  await card.click()
  await expect(tiles).toHaveCount(12)
  await page.waitForTimeout(300) // the fade
  await info.attach('album', { body: await page.screenshot(), contentType: 'image/png' })

  await album.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  const scrolled = await album.evaluate((el) => el.scrollTop)
  expect(scrolled).toBeGreaterThan(0)
  // The buttons stay on screen however far the photos are scrolled.
  await expect(album.getByRole('button', { name: 'Appreciate' })).toBeInViewport({ ratio: 1 })
  await expect(album.getByRole('button', { name: 'Share' })).toBeInViewport({ ratio: 1 })
  await info.attach('album-end', { body: await page.screenshot(), contentType: 'image/png' })
  await tiles.last().click()
  const viewer = page.getByRole('dialog', { name: `Whole event ${project} by Sample Organizer ${project}` })
  await expect(viewer.getByText('12 of 12')).toBeVisible()
  await expect(viewer.getByRole('group')).toHaveCount(0)
  await page.waitForTimeout(300) // the fade
  await info.attach('album-photo', { body: await page.screenshot(), contentType: 'image/png' })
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

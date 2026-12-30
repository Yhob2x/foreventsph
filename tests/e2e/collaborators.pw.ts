import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// WP-2.17 end to end: an owner makes an event album, credits Rival Studio, Rival accepts, the public sees the
// event team and can contact the collaborator, then Rival leaves and the credit disappears.
// Each browser project has its own crediting business (support/fixtures.php); Rival Studio is shared, so every
// step below targets this project's album by its title.

test('E2E-17 (WP-2.17) event collaborators: invite, accept, public team list, contact, leave', async ({ page }) => {
  const project = test.info().project.name
  const owner = project === 'desktop' ? 'Sample Events Desktop' : 'Sample Events Phone'
  const slug = `collab-${project}`
  const title = `Santos wedding ${project}`
  await stubExternal(page)

  // The owner makes an album; it stays open so its photos can be chosen right there.
  await signIn(page, 'crediter')
  await page.goto(`/supplier/${slug}/photos`)
  await page.getByRole('button', { name: 'New album' }).click()
  await page.getByRole('dialog', { name: 'New album' }).getByLabel('Title').fill(title)
  await page.getByRole('dialog', { name: 'New album' }).getByRole('button', { name: 'Save album' }).click()
  const albumDialog = page.getByRole('dialog', { name: 'Edit album' })
  const albums = page.getByRole('list', { name: 'Albums' })
  const row = albums.getByRole('listitem').filter({ hasText: title })

  // With no photo yet, Credits warns that credits would show nowhere.
  await albumDialog.getByRole('button', { name: 'Cancel' }).click()
  await row.getByRole('button', { name: 'Credits' }).click()
  await expect(page.getByRole('dialog', { name: 'Credit suppliers' }).getByRole('note')).toContainText('no public photo yet')
  await page.keyboard.press('Escape')

  // Edit album: tap a photo to put it in the album.
  await row.getByRole('button', { name: 'Edit album' }).click()
  const picker = albumDialog.getByRole('group', { name: /Photos in this album/ })
  await picker.getByRole('button').first().click()
  await expect(picker.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(albumDialog.getByText('Photos in this album (1)')).toBeVisible()
  await albumDialog.getByRole('button', { name: 'Cancel' }).click()

  // The owner's own profile shows the album as one picture too, before the other work (WP-9.27).
  const manage = page.url()
  await page.goto(`/supplier/${slug}`)
  await expect(page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: title })).toContainText('1 item')
  await expect(page.getByRole('list', { name: 'Work' }).getByRole('listitem')).toHaveCount(1)
  await test.info().attach('own-work', { body: await page.screenshot(), contentType: 'image/png' })
  await page.goto(manage)
  await expect(row).toContainText('1 item')

  // Credits: search, give a role, invite; the same supplier cannot be invited twice.
  await row.getByRole('button', { name: 'Credits' }).click()
  const credits = page.getByRole('dialog', { name: 'Credit suppliers' })
  await expect(credits.getByRole('note')).toHaveCount(0)
  await credits.getByLabel('Supplier name').fill('Rival')
  const results = credits.getByRole('list', { name: 'Search results' })
  await results.getByLabel('Role of Rival Studio').fill('Second shooter')
  await results.getByRole('button', { name: 'Invite' }).click()
  await expect(credits.getByText('Pending')).toBeVisible()
  await expect(credits.getByText('Second shooter')).toBeVisible()
  await expect(results.getByText('Credited')).toBeVisible()
  await expect(results.getByRole('button', { name: 'Invite' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  // Pending credits are not public.
  await signIn(page, 'guest')
  await page.goto(`/suppliers/${slug}`)
  await expect(page.getByRole('button', { name: title })).toBeVisible()
  await expect(page.getByRole('button', { name: `${owner} and 1 collaborator` })).toHaveCount(0)

  // Rival accepts from its own Manage photos.
  await signIn(page, 'rival')
  await page.goto('/supplier/rival-studio/photos')
  const invitation = page.getByRole('list', { name: 'Invitations' }).getByRole('listitem').filter({ hasText: title })
  await expect(invitation).toContainText(`by ${owner} · you: Second shooter`)
  await invitation.getByRole('button', { name: 'Accept' }).click()
  await expect(page.getByRole('list', { name: 'Accepted credits' }).getByRole('listitem').filter({ hasText: title })).toBeVisible()

  // The public sees the event team on the album, with View profile and Contact; the list fits a phone screen.
  await signIn(page, 'guest')
  await page.goto(`/suppliers/${slug}`)
  await page.getByRole('button', { name: `${owner} and 1 collaborator` }).click()
  const team = page.getByRole('dialog')
  await expect(team.getByText('Owner')).toBeVisible()
  await expect(team.getByText('Second shooter')).toBeVisible()
  await expect(team.getByRole('link', { name: 'Rival Studio', exact: true })).toHaveAttribute('href', '/suppliers/rival-studio')
  const box = await team.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await team.getByRole('link', { name: 'Contact Rival Studio' }).click()
  await expect(page).toHaveURL(/\/suppliers\/rival-studio\?inquire=1$/)
  await expect(page.getByRole('dialog', { name: 'Message Rival Studio' })).toBeVisible()
  await page.keyboard.press('Escape')

  // Rival's profile lists the album under Collaborations, as the owner's work.
  const collaborations = page.getByRole('list', { name: 'Collaborations' })
  const card = collaborations.getByRole('link', { name: new RegExp(title) })
  await expect(card).toContainText(`by ${owner} · Second shooter`)
  await card.click()
  await expect(page).toHaveURL(new RegExp(`/suppliers/${slug}#photo-`))

  // The feed carries the credit on that album's photo.
  const feed = await page.request.get(`/api/v1/portfolio?q=${encodeURIComponent(owner)}&per_page=48`)
  const items = (await feed.json()).data as { album: { title: string } | null; collaborators: { name: string }[] }[]
  expect(items.find((item) => item.album?.title === title)?.collaborators.map((c) => c.name)).toEqual(['Rival Studio'])

  // Rival leaves; the credit is gone from the album and from Rival's profile.
  await signIn(page, 'rival')
  await page.goto('/supplier/rival-studio/photos')
  await page.getByRole('button', { name: `Leave credit on ${title}` }).click()
  await expect(page.getByRole('button', { name: `Leave credit on ${title}` })).toHaveCount(0)
  await signIn(page, 'guest')
  await page.goto(`/suppliers/${slug}`)
  await expect(page.getByRole('button', { name: title })).toBeVisible()
  await expect(page.getByRole('button', { name: `${owner} and 1 collaborator` })).toHaveCount(0)
})

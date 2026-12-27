import { expect } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// WP-4.8: the free trial, a saved reply and a quotation picture, as one owner meets them.
test('E2E-25 an owner tries Pro, answers with a saved reply and downloads a quotation', async ({ page }) => {
  const slug = `trial-${test.info().project.name}`
  await stubExternal(page)
  await signIn(page, 'trier')
  const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // The window opens by itself once, and its button is in view without scrolling.
  await page.goto(`/supplier/${slug}/dashboard`)
  const intro = page.getByRole('dialog', { name: 'Introducing foreventsPh Pro' })
  await expect(intro.getByRole('button', { name: 'Try Pro free for 14 days' })).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(intro).toBeHidden()
  await page.reload()
  await expect(page.getByRole('button', { name: 'See what Pro does' })).toBeVisible()
  await expect(intro).toBeHidden()

  await page.getByRole('button', { name: 'See what Pro does' }).click()
  await intro.getByRole('button', { name: 'Try Pro free for 14 days' }).click()
  await expect(page.getByRole('heading', { name: /^Pro is on until / })).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.goto(`/supplier/${slug}/plan`)
  await expect(page.getByText(/^Free trial until /)).toBeVisible()
  await noSideScroll()

  // A saved reply lands in the message box with the name, and is sent only by the supplier.
  await page.goto(`/supplier/${slug}/inquiries`)
  await page.getByRole('button', { name: /Ana Sample/ }).click()
  await page.getByRole('button', { name: 'Messages', exact: true }).click()
  await page.getByRole('button', { name: 'Saved replies' }).click()
  const replies = page.getByRole('dialog', { name: 'Saved replies' })
  await replies.getByRole('button', { name: 'Add a reply' }).click()
  await replies.getByLabel('Title').fill('Price')
  await replies.getByLabel('Reply', { exact: true }).fill('Hi {name}, full coverage is ₱18,000.')
  await replies.getByRole('button', { name: 'Save reply' }).click()
  await replies.getByRole('button', { name: 'Use Price' }).click()
  const box = page.getByLabel('Write a message')
  await expect(box).toHaveValue('Hi Ana Sample, full coverage is ₱18,000.')
  await expect(box).toBeFocused()

  // The quotation starts from the inquiry; the picture is drawn and downloaded.
  await page.getByRole('button', { name: 'Make a quotation' }).click()
  const form = page.getByRole('dialog', { name: 'Make a quotation' })
  await expect(form.getByLabel('Customer name (optional)')).toHaveValue('Ana Sample')
  await form.getByLabel('Description').fill('Full-day photo coverage')
  await form.getByLabel('Price each (₱)').fill('18,000')
  await expect(form.getByLabel('Quotation total')).toHaveText('₱18,000')
  await form.getByRole('button', { name: 'See a preview' }).click()
  const picture = form.getByRole('img', { name: 'Preview of your quotation' })
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1080)
  const download = page.waitForEvent('download')
  await form.getByRole('button', { name: 'Download' }).click()
  expect((await download).suggestedFilename()).toBe(`${slug}-quotation.png`)
  await expect(form.getByText('Saved and downloaded.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(form).toBeHidden()

  await page.goto(`/supplier/${slug}/inquiries?view=quotations`)
  await expect(page.getByRole('button', { name: 'Open the quotation for Ana Sample' })).toBeVisible()
  await noSideScroll()
})

import { expect, type Page } from '@playwright/test'
import { signIn, stubExternal, test } from './support/browser'

// WP-6.1 end to end: one person plans and publishes, a helper joins as viewer, an admin takes it down and approves it again, someone else copies
// the plan and changes the copy, and the original stays as it was. Each browser project has its own three people.

const TABS = ['', '/checklist', '/budget', '/suppliers', '/proposals', '/recommendations', '/inspiration', '/timeline', '/event-day', '/guests', '/documents', '/people', '/publish', '/settings']

async function fits(page: Page) {
  await expect(page.locator('h1')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0)
}

/** Reads one amount of the Budget tab, by its label. */
const total = (page: Page, label: string) => page.locator('dl').first().locator('div').filter({ hasText: label }).first()

test('E2E-19 (WP-6.1) event planner: plan, invite, publish, take down, approve, copy, customise', async ({ page }) => {
  test.setTimeout(120_000) // one journey of four people
  const project = test.info().project.name
  const title = `Garden wedding ${project}`
  await stubExternal(page)

  // A guest reads about the planner, then a customer makes a plan.
  await page.goto('/event-planner')
  await fits(page)
  await signIn(page, 'planner')
  await page.goto('/account/plans/new')
  await page.getByLabel('Name your plan').fill(title)
  await page.locator('label').filter({ has: page.locator('input[name="event_type"][value="wedding"]') }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  const year = new Date().getFullYear() + 1
  await page.getByLabel(/date/i).first().fill(`${year}-06-20`)
  await page.getByLabel(/budget/i).first().fill('150,000')
  await page.getByLabel(/guests/i).first().fill('120')
  await fits(page)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByLabel('Theme (optional)').fill('Rustic garden')
  await page.getByRole('button', { name: 'Next' }).click()
  await fits(page)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('heading', { name: 'Check your plan' })).toBeVisible()
  await fits(page)
  await page.getByRole('button', { name: 'Create plan', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  const plan = new URL(page.url()).pathname
  await expect(page.getByText('₱150,000').first()).toBeVisible()

  // A supplier from the marketplace goes into the plan. It is a choice, not a booking.
  await page.goto('/suppliers/sample-studio-0')
  await page.getByRole('button', { name: 'Add to plan' }).first().click()
  const add = page.getByRole('dialog', { name: 'Add to plan' })
  await add.getByRole('button', { name: new RegExp(title) }).click()
  await expect(add.getByText(`Added to ${title}.`)).toBeVisible()
  await add.getByRole('link', { name: 'Open plan' }).click()
  await page.getByLabel('Status of Sample Studio').selectOption({ label: 'Selected' })
  await expect(page.getByRole('status').filter({ hasText: 'Sample Studio: Selected' })).toBeVisible()

  // Checklist and budget.
  await page.goto(`${plan}/checklist`)
  await page.getByRole('checkbox').first().click()
  await expect(page.getByRole('checkbox').first()).toBeChecked()
  await expect(page.getByText('Task done.')).toBeVisible()
  await page.goto(`${plan}/budget`)
  await page.getByRole('button', { name: 'Add item' }).click()
  const item = page.getByRole('dialog', { name: 'Add a budget item' })
  await item.getByLabel('What is it for?').fill('Garden lights')
  await item.getByLabel('Planned amount (PHP)').fill('160,000')
  await item.getByLabel('Actual cost (PHP)').fill('4321')
  await item.getByLabel('Quotation notes (optional)').fill('Ask for a discount')
  await item.getByRole('button', { name: 'Add item' }).click()
  await expect(page.getByText(/more than your total budget/)).toBeVisible()

  // Every tab fits the screen.
  for (const tab of TABS) {
    await page.goto(plan + tab)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await fits(page)
  }

  // A helper joins with the link, can look, and does not see what was paid.
  await page.goto(`${plan}/people`)
  await page.getByLabel('Their Google email').fill(`helper-${project}@example.test`)
  await page.getByLabel('What they can do').selectOption('viewer')
  await page.getByRole('button', { name: 'Make link' }).click()
  const invite = await page.getByLabel(/^Link for/).inputValue()
  await signIn(page, 'helper')
  await page.goto(new URL(invite).pathname)
  await page.getByRole('button', { name: 'Join plan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await page.goto(`${plan}/budget`)
  await expect(page.getByText('Garden lights')).toBeVisible()
  await expect(page.getByText('4,321')).toHaveCount(0)
  await expect(page.getByText('Ask for a discount')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add item' })).toHaveCount(0)

  // The owner previews, agrees and publishes. Everybody finds the plan at once, without an admin.
  await signIn(page, 'planner')
  await page.goto(`${plan}/publish`)
  await page.getByLabel('Name people see').fill('Bea')
  await page.getByRole('checkbox', { name: /Planned budget/ }).check()
  await page.getByRole('button', { name: 'See what people will see' }).click()
  const preview = page.getByRole('region', { name: 'Preview' })
  await expect(preview).toContainText('Garden lights')
  await expect(preview).not.toContainText('4,321')
  await expect(preview).not.toContainText('Ask for a discount')
  await fits(page)
  await page.getByRole('checkbox', { name: /I agree to share/ }).check()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByText('Your plan is public. People can find it in Discover Event Plans.')).toBeVisible()

  // An admin checks it afterwards: takes it down, the owner sends it again, and only then it needs an approval.
  const decide = async (button: string, reason: string, done: string) => {
    await page.getByRole('button', { name: button }).click()
    await page.getByRole('dialog').getByLabel('Reason').fill(reason)
    await page.getByRole('dialog').getByRole('button', { name: button }).click()
    await expect(page.getByText(done)).toBeVisible()
  }
  await signIn(page, 'admin')
  await page.goto('/admin/event-plans')
  await page.getByRole('button', { name: `Open ${title}` }).click()
  await decide('Hide plan', 'The photos are copied.', 'Plan hidden.')
  await signIn(page, 'guest')
  await page.goto(`/event-plans?q=${encodeURIComponent(title)}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: new RegExp(title) })).toHaveCount(0)
  await signIn(page, 'planner')
  await page.goto(`${plan}/publish`)
  await expect(page.getByText('The photos are copied.')).toBeVisible()
  await page.getByLabel('Name people see').fill('Bea')
  await page.getByRole('checkbox', { name: /Planned budget/ }).check()
  await page.getByRole('button', { name: 'See what people will see' }).click()
  await page.getByRole('checkbox', { name: /I agree to share/ }).check()
  await page.getByRole('button', { name: 'Send for review' }).click()
  await expect(page.getByText('Waiting for review.')).toBeVisible()
  await signIn(page, 'admin')
  await page.goto('/admin/event-plans')
  await page.getByRole('button', { name: 'Show waiting' }).click()
  await page.getByRole('button', { name: `Open ${title}` }).click()
  await decide('Approve plan', 'Checked, nothing private in it.', 'Plan approved.')

  // Someone else finds it, reads it and makes an own copy for another date and budget.
  await signIn(page, 'copier')
  await page.goto(`/event-plans?q=${encodeURIComponent(title)}`)
  await page.getByRole('link', { name: new RegExp(title) }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  const shared = new URL(page.url()).pathname
  await page.waitForLoadState('networkidle')
  await fits(page)
  await expect(page.getByText('4,321')).toHaveCount(0)
  await page.getByRole('button', { name: 'Use this plan' }).click()
  const use = page.getByRole('dialog', { name: 'Use this plan' })
  expect(await use.evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)).toBeLessThanOrEqual(0)
  await use.getByLabel('Name of your plan').fill(`Our copy ${project}`)
  await use.getByLabel(/date/i).first().fill(`${year}-11-14`)
  await use.getByLabel(/budget/i).first().fill('90000')
  await use.getByRole('button', { name: 'Make my copy' }).click()
  await expect(page.getByRole('heading', { name: 'This plan is yours now' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: `Our copy ${project}` })).toBeVisible()
  await fits(page)
  const copy = new URL(page.url()).pathname
  expect(copy).not.toBe(plan)

  // The supplier is a suggestion again, no task is done, and no cost came along.
  await page.goto(`${copy}/suppliers`)
  await expect(page.getByLabel('Status of Sample Studio')).toHaveValue('suggested')
  await page.goto(`${copy}/budget`)
  await expect(total(page, 'Total budget')).toContainText('90,000')
  await expect(page.getByText('4,321')).toHaveCount(0)
  await page.goto(`${copy}/checklist`)
  await expect(page.getByRole('checkbox').first()).not.toBeChecked()
  await page.getByRole('button', { name: /^Edit "/ }).first().click()
  await page.getByRole('dialog').getByRole('textbox').first().fill('Changed in the copy')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Changed in the copy')).toBeVisible()

  // The original did not change, is closed to the copier, and its owner sees one copy.
  await page.goto(plan)
  await expect(page.getByRole('heading', { name: 'Plan not found' })).toBeVisible()
  await signIn(page, 'planner')
  await page.goto(`${plan}/checklist`)
  await expect(page.getByRole('checkbox').first()).toBeChecked()
  await expect(page.getByText('Changed in the copy')).toHaveCount(0)
  await page.goto(`${plan}/publish`)
  await expect(page.getByText('Copied by 1 person')).toBeVisible()

  // Taking it down closes the page; the copy stays.
  await page.getByRole('button', { name: 'Stop sharing' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stop sharing' }).click()
  await expect(page.getByText('Your plan is no longer shared.')).toBeVisible()
  await signIn(page, 'copier')
  expect((await page.goto(shared))!.status()).toBe(404)
  await page.goto(copy)
  await expect(page.getByRole('heading', { level: 1, name: `Our copy ${project}` })).toBeVisible()
})

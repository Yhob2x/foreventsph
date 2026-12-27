import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as billingApi from '@/lib/supplier/billing'
import type { Billing, PlanOffer, Subscription } from '@/lib/supplier/billing'
import { getSupplierStats, type SupplierStats } from '@/lib/supplier/stats-api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn() }))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []) }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }))

const billing = vi.mocked(billingApi)
const ID = '01jfake0000000000000000001'

// Synthetic plans and numbers for tests only.
const offer = (code: string, name: string, overrides: Partial<PlanOffer>): PlanOffer => ({
  code, name, description: null, price_monthly: '0.00', price_annual: null, is_default: false, is_current: false, offered: true,
  limits: { portfolio_photos: 12, analytics_level: 'basic', featured_eligible: false, saved_replies: false, quotations: false }, ...overrides,
})
const pro = offer('pro', 'Pro', { price_monthly: '399.00', price_annual: '3990.00', limits: { portfolio_photos: 60, analytics_level: 'advanced', featured_eligible: false, saved_replies: true, quotations: true } })
const data = (overrides: Partial<Billing> = {}): Billing => ({
  current: null, current_plan: { code: 'free', name: 'Free' }, pending_payment: null, plan_held: false, plans: [offer('free', 'Free', { is_default: true, is_current: true, offered: false }), pro],
  payment_instructions: 'GCash 09XX', payments: [], can_manage: true, trial_offer: { plan: 'Pro', days: 14 }, pro_window: true, ...overrides,
})
const trial: Subscription = {
  id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'monthly', price_amount: '0.00', current_period_start: '2026-12-25T02:00:00+00:00',
  current_period_end: '2027-01-08T02:00:00+00:00', grace_ends_at: null, cancel_at_period_end: false, granted: true, trial: true,
}
const none = { profile_views: 0, photo_views: 0, contact_clicks: 0, inquiries: { total: 0, new: 0, viewed: 0, responded: 0, closed: 0 }, leads: { received: 0, viewed: 0, declined: 0, proposals_sent: 0, proposals_accepted: 0, contact_shares: 0 } }
const stats = (views: number, inquiries: number): SupplierStats => ({
  days: 30, level: 'basic', current: { ...none, profile_views: views, inquiries: { ...none.inquiries, total: inquiries } }, previous: none, daily: [], top_work: [], inquiries_by_package: [], saves: 0, appreciations: 0, response_rate: null,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness({ status: 'published' }))
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements(2))
  vi.mocked(getSupplierStats).mockResolvedValue(stats(0, 0))
  billing.fetchBilling.mockResolvedValue(data())
  billing.markProWindow.mockResolvedValue(undefined)
})
const TITLE = 'Introducing foreventsPh Pro'

describe('the window about Pro (WP-4.8)', () => {
  it('opens by itself once, and again only from the button, which gets the focus back', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/dashboard')
    const window = await screen.findByRole('dialog', { name: TITLE })
    expect(billing.markProWindow).toHaveBeenCalledTimes(1)
    expect(billing.markProWindow).toHaveBeenCalledWith(ID)
    // Only what this plan really adds to Free.
    expect(within(within(window).getByRole('list', { name: 'What Pro adds' })).getAllByRole('listitem').map((item) => item.textContent?.trim())).toEqual([
      'Quotations with your logo', 'Saved replies', 'Portfolio photos: 60', 'Dashboard history: 1 year', 'Top work and inquiries per package', 'Download daily numbers (CSV)',
    ])
    expect(within(window).getByText('Then ₱3,990 a year (2 months free, about ₱11 a day) or ₱399 a month if you choose to pay. No card.')).toBeInTheDocument()
    expect(within(window).getByText('Sample')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'See what Pro does' })
    await user.click(button)
    await user.click(within(screen.getByRole('dialog', { name: TITLE })).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(button).toHaveFocus())
    expect(billing.markProWindow).toHaveBeenCalledTimes(1)
  })

  it('does not open by itself when the server says no', async () => {
    billing.fetchBilling.mockResolvedValue(data({ pro_window: false }))
    renderRoute('/supplier/test-supplier/dashboard')
    expect(await screen.findByRole('button', { name: 'See what Pro does' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(billing.markProWindow).not.toHaveBeenCalled()
  })

  it('does not open over another dialog', async () => {
    const other = document.createElement('div')
    other.setAttribute('role', 'dialog')
    document.body.append(other)
    renderRoute('/supplier/test-supplier/dashboard')
    expect(await screen.findByRole('button', { name: 'See what Pro does' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: TITLE })).not.toBeInTheDocument()
    expect(billing.markProWindow).not.toHaveBeenCalled()
    other.remove()
  })

  it('shows their own numbers, and leaves out what is not there', async () => {
    const { unmount } = renderRoute('/supplier/test-supplier/dashboard')
    const empty = await screen.findByRole('dialog', { name: TITLE })
    expect(within(empty).queryByText('Your last 30 days:')).not.toBeInTheDocument()
    expect(empty.querySelector('img')).toBeNull()
    unmount()

    vi.mocked(getSupplierStats).mockResolvedValue(stats(48, 1))
    vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness({ status: 'published', logo: { processing_status: 'ready', url: '/logo.jpg' } }))
    renderRoute('/supplier/test-supplier/dashboard')
    const full = await screen.findByRole('dialog', { name: TITLE })
    expect((await within(full).findByText('Your last 30 days:')).parentElement).toHaveTextContent('Your last 30 days: 48 profile views, 1 inquiry')
    await waitFor(() => expect(full.querySelectorAll('img')).toHaveLength(1))
  })

  it('starts the trial and says when it ends', async () => {
    billing.startTrial.mockResolvedValue(trial)
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/dashboard')
    const window = await screen.findByRole('dialog', { name: TITLE })
    billing.fetchBilling.mockResolvedValue(data({ current: trial, current_plan: { code: 'pro', name: 'Pro' }, plans: [offer('free', 'Free', { is_default: true, offered: false }), { ...pro, is_current: true }], trial_offer: null, pro_window: false }))
    await user.click(within(window).getByRole('button', { name: 'Try Pro free for 14 days' }))
    expect(await screen.findByRole('dialog', { name: 'Pro is on until 8 Jan 2027' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'See what Pro does' })).not.toBeInTheDocument())
  })

  it('says "See plans" when the trial is used', async () => {
    billing.fetchBilling.mockResolvedValue(data({ trial_offer: null }))
    renderRoute('/supplier/test-supplier/dashboard')
    const window = await screen.findByRole('dialog', { name: TITLE })
    expect(within(window).getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/supplier/test-supplier/plan')
    expect(within(window).queryByText(/No card/)).not.toBeInTheDocument()
  })
})

describe('the trial on the Plan page (WP-4.8)', () => {
  it('offers it on the plan it is for and groups the features in one comparison', async () => {
    billing.startTrial.mockResolvedValue(trial)
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')
    const card = (await screen.findByRole('heading', { name: 'Pro' })).closest('li')!
    expect(within(card).getByText('No payment details needed. It ends by itself.')).toBeInTheDocument()
    const table = within(screen.getByRole('table', { name: 'Compare plans' }))
    for (const name of ['Save time', 'Saved replies', 'Look professional', 'Quotations with your logo', 'Know what works']) expect(table.getByRole('rowheader', { name })).toBeInTheDocument()
    expect(within(card).queryByText('Saved replies')).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Try Pro free for 14 days' }))
    await waitFor(() => expect(billing.startTrial).toHaveBeenCalledWith(ID))
    expect(await screen.findByText('Your free trial has started.')).toBeInTheDocument()
  })

  it('says until when the trial runs, not that foreventsPh gave the plan', async () => {
    billing.fetchBilling.mockResolvedValue(data({ current: trial, current_plan: { code: 'pro', name: 'Pro' }, trial_offer: null, pro_window: false }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText('Free trial until 8 Jan 2027')).toBeInTheDocument()
    expect(screen.queryByText('Given by foreventsPh')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel plan' })).not.toBeInTheDocument()
  })
})

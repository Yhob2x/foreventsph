import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as billingApi from '@/lib/supplier/billing'
import * as weeksApi from '@/lib/supplier/featured-weeks'
import type { FeaturedWeek, FeaturedWeeksOverview } from '@/lib/supplier/featured-weeks'
import * as supplierApi from '@/lib/supplier/api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn() }))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []) }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []),
}))

const billing = vi.mocked(billingApi)
const weeks = vi.mocked(weeksApi)
const ID = '01jfake0000000000000000001'
const place = { category: { name: 'Photography', slug: 'photography' }, location: { name: 'Kabankalan City', slug: 'kabankalan-city' } }
const week = (state: FeaturedWeek['state'], extra: Partial<FeaturedWeek> = {}): FeaturedWeek => ({
  id: '01jweek0000000000000000001', payment_id: '01jpay00000000000000000001', ...place, starts_on: '2035-01-08', ends_on: '2035-01-14', state, profile_views: 0, refund_requested: false, payment_pending: state === 'waiting', ...extra,
})
const overview = (extra: Partial<FeaturedWeeksOverview> = {}): FeaturedWeeksOverview => ({
  price: '199.00', min_businesses: 8, open: true, on_plan: true, public: true, categories: [place.category], towns: [place.location, { name: 'Sipalay', slug: 'sipalay-city' }], weeks: [], ...extra,
})
const free = { code: 'free', name: 'Free', description: null, price_monthly: '0.00', price_annual: null, is_default: true, is_current: false, offered: false, limits: { analytics_level: 'basic', featured_eligible: false } }
const pro = { ...free, code: 'pro', name: 'Pro', price_monthly: '399.00', is_default: false, is_current: true, offered: true, limits: { analytics_level: 'advanced', featured_eligible: true } }
const plan = (extra: Partial<billingApi.Billing> = {}): billingApi.Billing => ({
  current: null, current_plan: { code: 'pro', name: 'Pro' }, pending_payment: null, plan_held: false, plans: [free, pro], payment_instructions: 'GCash 0900 (test)', payments: [], can_manage: true, ...extra,
})
const open = async () => {
  renderRoute('/supplier/test-supplier/plan')
  return screen.findByRole('region', { name: /^Featured week/ })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness())
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements(2))
  billing.fetchBilling.mockResolvedValue(plan())
  weeks.getFeaturedWeeks.mockResolvedValue(overview())
  weeks.getWeekChoices.mockResolvedValue({ listed: 12, weeks: [
    { starts_on: '2035-01-08', free: 2, reason: null }, { starts_on: '2035-01-15', free: 0, reason: 'full' },
    { starts_on: '2035-01-22', free: 1, reason: null }, { starts_on: '2035-01-29', free: 3, reason: 'limit' },
  ] })
})

describe('Featured week on the Plan page (WP-4.9)', () => {
  it('buys the chosen week and shows it as waiting', async () => {
    const user = userEvent.setup()
    weeks.bookWeek.mockResolvedValue({} as never)
    const section = await open()
    expect(await within(section).findByRole('heading', { name: 'Featured week, ₱199' })).toBeInTheDocument()
    expect(within(section).getByText('Show your business at the top of one category in one town for a week, labeled “Featured”. Your normal rank stays the same.')).toBeInTheDocument()
    expect(within(section).getByLabelText('Category')).toHaveValue('photography') // the only one
    expect(within(section).queryByText('1. Pay ₱199')).not.toBeInTheDocument()
    await user.selectOptions(await within(section).findByLabelText('Town'), 'kabankalan-city')
    expect(await within(section).findByText('12 businesses are listed here.')).toBeInTheDocument()

    // A week that cannot be chosen says why.
    expect(within(section).getByRole('radio', { name: '15 Jan 2035 – 21 Jan 2035 Full' })).toBeDisabled()
    expect(within(section).getByRole('radio', { name: /29 Jan 2035 – 4 Feb 2035 At most 2 of your weeks in any 4/ })).toBeDisabled()
    await user.click(within(section).getByRole('radio', { name: '8 Jan 2035 – 14 Jan 2035 2 places free' }))
    expect(within(section).queryByText(/This week starts soon/)).not.toBeInTheDocument()
    expect(within(section).getByText('GCash 0900 (test)')).toBeInTheDocument()
    const receipt = new File(['x'], 'receipt.png', { type: 'image/png' })
    await user.upload(within(section).getByLabelText('Attach receipt'), receipt)
    await user.type(within(section).getByLabelText('Reference number (optional)'), ' BANK-778 ')
    weeks.getFeaturedWeeks.mockResolvedValue(overview({ weeks: [week('waiting')] }))
    await user.click(within(section).getByRole('button', { name: 'Send for approval' }))

    expect(weeks.bookWeek).toHaveBeenCalledWith(ID, expect.objectContaining({ category: 'photography', location: 'kabankalan-city', starts_on: '2035-01-08', receipt, payer_reference: 'BANK-778' }))
    expect(await within(section).findByText('Waiting for our check')).toBeInTheDocument()
    expect(within(section).getByText('Receipt sent. The place is held while we check it.')).toBeInTheDocument()
    expect(within(section).queryByRole('form', { name: 'Buy a featured week' })).not.toBeInTheDocument()
    expect(within(section).getByText('You can buy another week after we have checked the payment that is waiting.')).toBeInTheDocument()
  })

  it('keeps the reference when the week was just taken, and the same key when only the answer was lost', async () => {
    const user = userEvent.setup()
    const section = await open()
    await user.selectOptions(await within(section).findByLabelText('Town'), 'kabankalan-city')
    await user.click(await within(section).findByRole('radio', { name: /^8 Jan/ }))
    await user.type(within(section).getByLabelText('Reference number (optional)'), 'GC-1234')
    await user.upload(within(section).getByLabelText('Attach receipt'), new File(['x'], 'receipt.png', { type: 'image/png' }))
    const send = () => user.click(within(section).getByRole('button', { name: 'Send for approval' }))
    weeks.bookWeek.mockRejectedValueOnce(new ApiError({ message: 'Network error', status: 0, code: 'NETWORK_ERROR' }))
    await send()
    expect(await within(section).findByText(/Network error/)).toBeInTheDocument()
    weeks.bookWeek.mockRejectedValueOnce(new ApiError({ message: 'This week was just taken. Choose another.', status: 409, code: 'WEEK_TAKEN' }))
    await send()
    expect(await within(section).findByText('This week was just taken. Choose another.')).toBeInTheDocument()
    const keys = weeks.bookWeek.mock.calls.map(([, body]) => body.idempotency_key)
    expect(keys[0]).toBe(keys[1])
    expect(weeks.getWeekChoices.mock.calls.length).toBeGreaterThan(1)
    await user.click(within(section).getByRole('radio', { name: /^22 Jan/ }))
    expect(within(section).getByLabelText('Reference number (optional)')).toHaveValue('GC-1234')
    weeks.bookWeek.mockResolvedValue({} as never)
    await send()
    expect(weeks.bookWeek.mock.calls[2][1]).toMatchObject({ starts_on: '2035-01-22' })
    expect(weeks.bookWeek.mock.calls[2][1].idempotency_key).not.toBe(keys[0])
  })

  it('sells nothing where too few businesses are listed', async () => {
    weeks.getWeekChoices.mockResolvedValue({ listed: 5, weeks: [{ starts_on: '2035-01-08', free: 3, reason: null }] })
    const section = await open()
    await userEvent.setup().selectOptions(await within(section).findByLabelText('Town'), 'sipalay-city')
    expect(await within(section).findByText('Featured weeks open here when 8 businesses are listed. Now there are 5.')).toBeInTheDocument()
    expect(within(section).queryByRole('radio')).not.toBeInTheDocument()
  })

  it('warns when the week starts before we may have checked the payment', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })
    weeks.getWeekChoices.mockResolvedValue({ listed: 12, weeks: [{ starts_on: tomorrow, free: 2, reason: null }] })
    const user = userEvent.setup()
    const section = await open()
    await user.selectOptions(await within(section).findByLabelText('Town'), 'kabankalan-city')
    await user.click(await within(section).findByRole('radio', { name: /2 places free/ }))
    expect(within(section).getByText(/This week starts soon\. We check payments within one working day\./)).toBeInTheDocument()
  })

  it.each([
    ['Free', overview({ on_plan: false }), {}, 'Comes with Pro. You pay for each week apart.'],
    ['a draft', overview({ public: false }), {}, 'Publish your business first. Only a public business can be featured.'],
    ['an editor', overview({ weeks: [week('booked')] }), { can_manage: false }, 'Only the owner can buy a week.'],
  ])('says why there is no form for %s', async (_, data, extra, text) => {
    weeks.getFeaturedWeeks.mockResolvedValue(data)
    billing.fetchBilling.mockResolvedValue(plan(extra))
    const section = await open()
    expect(await within(section).findByText(text)).toBeInTheDocument()
    expect(within(section).queryByRole('form')).not.toBeInTheDocument()
    expect(within(section).queryByRole('button')).not.toBeInTheDocument()
  })

  it('is not there while payments are closed and nothing was bought', async () => {
    weeks.getFeaturedWeeks.mockResolvedValue(overview({ open: false }))
    renderRoute('/supplier/test-supplier/plan')
    await screen.findByRole('heading', { name: 'Plans' })
    await waitFor(() => expect(screen.queryByRole('region', { name: /^Featured week/ })).not.toBeInTheDocument())
  })

  it('moves a week that did not run, or asks for a refund', async () => {
    const user = userEvent.setup()
    weeks.getFeaturedWeeks.mockResolvedValue(overview({ on_plan: false, weeks: [week('rebook')] }))
    weeks.moveWeek.mockResolvedValue(week('booked'))
    const section = await open()
    await user.click(await within(section).findByRole('button', { name: 'Choose another week' }))
    const form = within(section).getByRole('form', { name: 'Choose another week' })
    expect(within(form).getByRole('button', { name: 'Use this week' })).toBeDisabled()
    await user.click(await within(form).findByRole('radio', { name: /^22 Jan/ }))
    await user.click(within(form).getByRole('button', { name: 'Use this week' }))
    expect(weeks.moveWeek).toHaveBeenCalledWith(ID, '01jweek0000000000000000001', '2035-01-22')
    expect(await within(section).findByText('Your week is moved.')).toBeInTheDocument()

    weeks.askWeekRefund.mockResolvedValue(week('rebook', { refund_requested: true }))
    weeks.getFeaturedWeeks.mockResolvedValue(overview({ weeks: [week('rebook', { refund_requested: true })] }))
    await user.click(within(section).getByRole('button', { name: 'Ask for a refund' }))
    await user.click(within(section).getByRole('button', { name: 'Yes, ask for a refund' }))
    await waitFor(() => expect(within(section).queryByRole('button', { name: /refund/i })).not.toBeInTheDocument())
    expect(within(section).getAllByText('Refund asked. We tell you when it is recorded.').length).toBeGreaterThan(0)
  })

  it('can withdraw a week that started before its payment was checked', async () => {
    weeks.getFeaturedWeeks.mockResolvedValue(overview({ weeks: [week('rebook', { payment_pending: true })] }))
    const section = await open()
    expect(await within(section).findByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Choose another week' })).toBeInTheDocument()
  })

  it('withdraws a waiting week and shows the views of one that ran', async () => {
    const user = userEvent.setup()
    billing.withdrawPayment.mockResolvedValue({} as never)
    weeks.getFeaturedWeeks.mockResolvedValue(overview({ weeks: [week('waiting'), week('ended', { id: '01jweek0000000000000000002', profile_views: 1 })] }))
    const section = await open()
    expect(await within(section).findByText(/1 profile view came from it/)).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'Withdraw' }))
    await user.click(within(section).getByRole('button', { name: 'Yes, withdraw it' }))
    expect(billing.withdrawPayment).toHaveBeenCalledWith(ID, '01jpay00000000000000000001')
    expect(await within(section).findByText('Payment withdrawn. The place is free again.')).toBeInTheDocument()
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as billingApi from '@/lib/supplier/billing'
import type { Billing, Payment, PlanOffer } from '@/lib/supplier/billing'
import { getSupplierStats } from '@/lib/supplier/stats-api'
import * as supplierApi from '@/lib/supplier/api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(), getEntitlements: vi.fn() }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []) }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})

const billing = vi.mocked(billingApi)
const ID = '01jfake0000000000000000001'

// Synthetic plans for tests only.
const offer = (code: string, overrides: Partial<PlanOffer> = {}): PlanOffer => ({
  code, name: code[0].toUpperCase() + code.slice(1), description: null, price_monthly: '0.00', price_annual: null, is_default: false, is_current: false, offered: true,
  limits: { portfolio_photos: 12, service_areas: 1, analytics_level: 'basic', featured_eligible: false }, ...overrides,
})
const free = offer('free', { is_default: true, is_current: true, offered: false })
const pro = offer('pro', { price_monthly: '199.00', price_annual: '1990.00', limits: { portfolio_photos: 50, service_areas: 1, analytics_level: 'standard', featured_eligible: false } })
const premium = offer('premium', { price_monthly: '399.00', limits: { portfolio_photos: null, service_areas: null, analytics_level: 'advanced', featured_eligible: true } })
const payment = (overrides: Partial<Payment> = {}): Payment => ({
  id: '01jpay00000000000000000001', plan: { code: 'pro', name: 'Pro' }, billing_interval: 'monthly', amount: '199.00', status: 'pending', method: 'gcash_manual',
  payer_reference: 'REF12345', period_start: null, period_end: null, reject_reason: null, refunded_amount: null, refund_reason: null,
  created_at: '2026-12-20T02:00:00+00:00', confirmed_at: null, ...overrides,
})
const data = (overrides: Partial<Billing> = {}): Billing => ({
  current: null, current_plan: { code: 'free', name: 'Free' }, pending_payment: null, plan_held: false, plans: [free, pro, premium],
  payment_instructions: 'GCash 09XX XXX XXXX\n  Name: Test Payee', payments: [], can_manage: true, ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness())
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements(2))
})

describe('Plan tab (WP-4.2)', () => {
  it('lists the plans with their prices, and what they hold only in the comparison', async () => {
    billing.fetchBilling.mockResolvedValue(data())
    renderRoute('/supplier/test-supplier/plan')

    expect(await screen.findByRole('heading', { name: 'Current plan: Free' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Plan' })).toHaveAttribute('aria-current', 'page')
    const proCard = screen.getByRole('heading', { name: 'Pro' }).closest('li')!
    expect(within(proCard).getByText('₱199')).toBeInTheDocument()
    // The year first, with what it saves; without a yearly price only the month.
    expect(proCard).toHaveTextContent('Pro₱1,990 per year, 2 months freeAbout ₱6 a day, paid once a year. Paying monthly for a year costs ₱2,388.or ₱199 per month')
    expect(screen.getByText('foreventsPh confirms each payment by hand after checking your receipt.')).toBeInTheDocument()
    expect(within(proCard).queryByText(/Portfolio photos/)).not.toBeInTheDocument()
    const featured = within(screen.getByRole('table', { name: 'Compare plans' })).getByRole('rowheader', { name: 'Can buy featured weeks (paid separately)' }).closest('tr')!
    expect(within(featured).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Not included', 'Not included', 'Included'])
    const premiumCard = screen.getByRole('heading', { name: 'Premium' }).closest('li')!
    expect(screen.queryByText(/Service areas/)).not.toBeInTheDocument()
    expect(within(premiumCard).queryByText(/per year/)).not.toBeInTheDocument()
    expect(screen.getByText('Your current plan')).toBeInTheDocument()
  })

  it('compares the plans side by side and marks the own plan', async () => {
    const included = { ...pro, is_current: true, limits: { ...pro.limits, premium_templates: true, catalog_photos: 30 } }
    billing.fetchBilling.mockResolvedValue(data({ current_plan: { code: 'pro', name: 'Pro' }, plans: [{ ...free, is_current: false }, included, premium] }))
    vi.mocked(supplierApi.getEntitlements).mockResolvedValue({ ...createEntitlements(2), plan: { code: 'pro', name: 'Pro' } })
    renderRoute('/supplier/test-supplier/plan')

    const table = await screen.findByRole('table', { name: 'Compare plans' })
    expect(within(table).getByRole('columnheader', { name: 'Pro Your plan' })).toBeInTheDocument()
    const cells = (label: string) => within(within(table).getByRole('rowheader', { name: label }).closest('tr')!).getAllByRole('cell').map((cell) => cell.textContent)
    expect(cells('Portfolio photos')).toEqual(['12', '50', 'Unlimited'])
    expect(cells('Dashboard history')).toEqual(['30 days', '90 days', '1 year'])
    expect(cells('Top work and inquiries per package')).toEqual(['Not included', 'Included', 'Included'])
    expect(cells('Download daily numbers (CSV)')).toEqual(['Not included', 'Not included', 'Included'])
    // Free and Premium have no value for this limit in the fixture.
    expect(cells('Photos in albums linked to a service')).toEqual(['Not set', '30', 'Not set'])

    expect(screen.queryByRole('list', { name: 'Your Pro plan includes' })).not.toBeInTheDocument()
    expect(await screen.findByText('Pro plan')).toBeInTheDocument()
  })

  it('has no table to compare with when only one plan is offered', async () => {
    billing.fetchBilling.mockResolvedValue(data({ plans: [free] }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByRole('list', { name: 'Your Free plan includes' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows the QR code and the instructions verbatim, needs a receipt, and sends the same idempotency key on a retry', async () => {
    billing.fetchBilling.mockResolvedValue(data({ payment_qr: 'abc123' }))
    billing.checkout
      .mockRejectedValueOnce(new ApiError({ message: 'Network error. Check your connection.', status: 0, code: 'NETWORK_ERROR' }))
      .mockResolvedValueOnce(payment())
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Choose Pro' }))
    const dialog = screen.getByRole('dialog', { name: 'Pay for Pro' })
    expect(within(dialog).getByText('Your plan starts when foreventsPh confirms your payment.')).toBeInTheDocument()
    const instructions = within(dialog).getByText((_, el) => el?.textContent === 'GCash 09XX XXX XXXX\n  Name: Test Payee')
    expect(instructions).toHaveClass('whitespace-pre-wrap')
    await user.click(within(dialog).getByLabelText('1 year, ₱1,990'))
    expect(within(dialog).getByRole('heading', { name: '1. Pay ₱1,990 with this QR code' })).toBeInTheDocument()
    const qr = `/api/v1/supplier/businesses/${ID}/billing/payment-qr?v=abc123`
    expect(within(dialog).getByRole('img', { name: 'QR code to pay foreventsPh' })).toHaveAttribute('src', qr)
    expect(within(dialog).getByRole('link', { name: 'Save QR picture' })).toHaveAttribute('href', qr)
    // Nothing can be sent without a receipt.
    const send = within(dialog).getByRole('button', { name: 'Send for approval' })
    expect(send).toBeDisabled()
    const attach = within(dialog).getByLabelText('Attach receipt')
    const huge = new File(['x'], 'huge.png', { type: 'image/png' })
    Object.defineProperty(huge, 'size', { value: 11 * 1024 * 1024 })
    await user.upload(attach, huge)
    expect(within(dialog).getByText('This picture is larger than 10 MB. Choose a smaller one.')).toBeInTheDocument()
    expect(send).toBeDisabled()
    const receipt = new File(['x'], 'receipt.png', { type: 'image/png' })
    await user.upload(attach, receipt)
    expect(within(dialog).getByText('receipt.png')).toBeInTheDocument()
    await user.click(send)
    expect(await within(dialog).findByText('Network error. Check your connection.')).toBeInTheDocument()
    // Another receipt: the old error is not about it.
    await user.upload(within(dialog).getByLabelText('Change receipt'), receipt)
    expect(within(dialog).queryByText('Network error. Check your connection.')).not.toBeInTheDocument()
    await user.click(send)

    await waitFor(() => expect(billing.checkout).toHaveBeenCalledTimes(2))
    const [first, second] = billing.checkout.mock.calls
    expect(first[0]).toBe(ID)
    expect(first[1]).toMatchObject({ plan_code: 'pro', billing_interval: 'annual', receipt, payer_reference: '' })
    expect(first[1].idempotency_key.length).toBeGreaterThanOrEqual(16)
    expect(second[1].idempotency_key).toBe(first[1].idempotency_key)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Receipt sent. foreventsPh checks it and tells you when your plan starts.')).toBeInTheDocument()
    // The message is above the plans; the focus must not go back to the button far below it.
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Current plan: Free' })).toHaveFocus())
  })

  it('offers no checkout while payment instructions are not set', async () => {
    billing.fetchBilling.mockResolvedValue(data({ payment_instructions: null }))
    renderRoute('/supplier/test-supplier/plan')

    expect(await screen.findByText('Paid plans are not open for payment yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Choose/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/confirms each payment by hand/)).not.toBeInTheDocument()
  })

  it('lets the owner open the receipt that was sent', async () => {
    billing.fetchBilling.mockResolvedValue(data({ pending_payment: payment({ has_receipt: true }), payments: [payment({ has_receipt: true })] }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')
    await user.click(await screen.findByRole('button', { name: 'View receipt: Pro, ₱199' }))
    expect(within(screen.getByRole('dialog', { name: 'Receipt' })).getByRole('img')).toHaveAttribute('src', `/api/v1/supplier/businesses/${ID}/billing/payments/01jpay00000000000000000001/receipt`)
  })

  it('shows staff everything read-only', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      can_manage: false,
      pending_payment: payment(),
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2027-01-20T15:59:59+00:00', grace_ends_at: null, cancel_at_period_end: false, granted: false },
    }))
    renderRoute('/supplier/test-supplier/plan')

    expect(await screen.findByText('Only the owner can change the plan.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Waiting for confirmation' })).toBeInTheDocument()
    expect(screen.getByText('Paid until 20 Jan 2027')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Choose|Withdraw|Cancel plan|renew/ })).not.toBeInTheDocument()
  })

  it('says at the top that the last payment was refused, and why, for a month', async () => {
    const refused = payment({ status: 'failed', reject_reason: 'Reference not found', created_at: new Date(Date.now() - 86_400_000).toISOString() })
    billing.fetchBilling.mockResolvedValue(data({ payments: [refused] }))
    const first = renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText('We could not confirm your last payment')).toBeInTheDocument()
    first.unmount()
    billing.fetchBilling.mockResolvedValue(data({ payments: [{ ...refused, created_at: new Date(Date.now() - 40 * 86_400_000).toISOString() }] }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText('Reason: Reference not found')).toBeInTheDocument()
    expect(screen.queryByText('We could not confirm your last payment')).not.toBeInTheDocument()
  })

  it('lets the owner withdraw a waiting payment and shows the history', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      pending_payment: payment(),
      payments: [payment(), payment({ id: '01jpay00000000000000000002', status: 'failed', reject_reason: 'Reference not found' }), payment({ id: '01jpay00000000000000000003', status: 'partially_refunded', refunded_amount: '99.50' })],
    }))
    billing.withdrawPayment.mockResolvedValue(payment({ status: 'void' }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    expect(await screen.findByText('Reason: Reference not found')).toBeInTheDocument()
    expect(screen.getByText('Refunded ₱99.50')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Choose/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(billing.withdrawPayment).not.toHaveBeenCalled()
    expect(screen.getByText(/If you already sent the money, do not withdraw this payment/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, withdraw it' }))
    expect(billing.withdrawPayment).toHaveBeenCalledWith(ID, '01jpay00000000000000000001')
  })

  it('cannot withdraw twice while the plan reloads, and drops the message when a new payment starts', async () => {
    let reload = undefined as unknown as (billing: Billing) => void
    billing.fetchBilling.mockResolvedValueOnce(data({ pending_payment: payment() })).mockReturnValueOnce(new Promise((resolve) => { reload = resolve }))
    billing.withdrawPayment.mockResolvedValue(payment({ status: 'void' }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Withdraw' }))
    await user.click(screen.getByRole('button', { name: 'Yes, withdraw it' }))
    expect(await screen.findByText('Payment withdrawn.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yes, withdraw it' })).toBeDisabled()

    reload(data())
    await user.click(await screen.findByRole('button', { name: 'Choose Pro' }))
    expect(screen.queryByText('Payment withdrawn.')).not.toBeInTheDocument()
  })

  it('still reports a failed cancel when another action started meanwhile', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2027-01-20T15:59:59+00:00', grace_ends_at: null, cancel_at_period_end: false, granted: false },
      current_plan: { code: 'pro', name: 'Pro' },
      plans: [offer('free', { is_default: true }), { ...pro, is_current: true }, premium],
    }))
    let fail = undefined as unknown as (error: Error) => void
    billing.cancelPlan.mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Cancel plan' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel at period end' }))
    await user.click(screen.getByRole('button', { name: 'Choose Premium' }))
    await user.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: 'Yes, cancel at period end' })).toBeDisabled()
    fail(new ApiError({ message: 'Could not cancel.', status: 500, code: 'SERVER_ERROR' }))
    expect(await screen.findByText('Could not cancel.')).toBeInTheDocument()
  })

  it('cancels a paid plan only after a confirm step', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2027-01-20T15:59:59+00:00', grace_ends_at: null, cancel_at_period_end: false, granted: false },
      current_plan: { code: 'pro', name: 'Pro' },
      plans: [offer('free', { is_default: true }), { ...pro, is_current: true }, premium],
    }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Cancel plan' }))
    expect(billing.cancelPlan).not.toHaveBeenCalled()
    expect(screen.getByText('Your plan stays active until 20 Jan 2027. After that, photos over 12 and extra service areas are hidden, and saved replies and quotations can only be read. Nothing is deleted, and all of it comes back if you upgrade again. Cancel?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, cancel at period end' }))
    expect(billing.cancelPlan).toHaveBeenCalledWith(ID)
  })

  it('asks nothing by itself once the plan is cancelled, so a second click cannot undo it', async () => {
    const current = { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2027-01-20T15:59:59+00:00', grace_ends_at: null, cancel_at_period_end: false, granted: false }
    billing.fetchBilling.mockResolvedValueOnce(data({ current })).mockResolvedValue(data({ current: { ...current, cancel_at_period_end: true } }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Cancel plan' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel at period end' }))
    expect(await screen.findByText('Ends on 20 Jan 2027')).toBeInTheDocument()
    expect(screen.getByText('Cancelled. Your plan stays active until this period ends.')).toHaveAttribute('role', 'status')
    expect(screen.getByRole('heading', { name: 'Current plan: Free' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Yes, keep it' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Keep my plan' })).toBeInTheDocument()
  })

  it('renews at the interval and price already paid for, and says the time left stays when another period is chosen', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'annual', price_amount: '1500.00', current_period_start: null, current_period_end: '2027-01-20T15:59:59+00:00', grace_ends_at: null, cancel_at_period_end: false, granted: false },
      plans: [offer('free', { is_default: true }), { ...pro, is_current: true }, premium],
    }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Pay to renew' }))
    const dialog = screen.getByRole('dialog', { name: 'Renew Pro' })
    expect(within(dialog).getByLabelText('1 year, ₱1,500')).toBeChecked()
    expect(within(dialog).getByRole('heading', { name: '1. Pay ₱1,500' })).toBeInTheDocument()
    expect(within(dialog).getByText('When foreventsPh confirms your payment, your plan is extended from 20 Jan 2027.')).toBeInTheDocument()

    await user.click(within(dialog).getByLabelText('1 month, ₱199'))
    expect(screen.getByRole('dialog', { name: 'Pay for Pro' })).toBeInTheDocument()
    expect(within(dialog).getByText('You keep the time you have. The new 1 month is added after 20 Jan 2027.')).toBeInTheDocument()
    expect(dialog).not.toHaveTextContent(/is lost|not credited|replaces your current plan/)
    expect(within(dialog).getByRole('heading', { name: '1. Pay ₱199' })).toBeInTheDocument()
  })

  it('does not call paying for a plan given by foreventsPh a renewal', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { ...{ id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'annual', price_amount: '1500.00', current_period_start: null, current_period_end: '2027-01-20T15:59:59+00:00', grace_ends_at: null, cancel_at_period_end: false, granted: false }, price_amount: '0.00', granted: true },
      plans: [offer('free', { is_default: true }), { ...pro, is_current: true }, premium],
    }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Pay for Pro' }))
    const dialog = screen.getByRole('dialog', { name: 'Pay for Pro' })
    expect(within(dialog).getByRole('heading', { name: '1. Pay ₱1,990' })).toBeInTheDocument()
    expect(within(dialog).getByText('You keep the time you have. The new 1 year is added after 20 Jan 2027.')).toBeInTheDocument()
  })

  it('promises no time left once the period is over', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'past_due', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2020-01-20T15:59:59+00:00', grace_ends_at: '2020-01-27T15:59:59+00:00', cancel_at_period_end: false, granted: false },
      plans: [offer('free', { is_default: true }), { ...pro, is_current: true }],
    }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    await user.click(await screen.findByRole('button', { name: 'Pay to renew' }))
    await user.click(screen.getByLabelText('1 year, ₱1,990'))
    expect(screen.getByText('Your plan starts when foreventsPh confirms your payment.')).toBeInTheDocument()
  })

  it('shows Free and Pro side by side, with Pro highlighted', async () => {
    billing.fetchBilling.mockResolvedValue(data({ plans: [free, pro] }))
    renderRoute('/supplier/test-supplier/plan')

    const card = (await screen.findByRole('heading', { name: 'Pro' })).closest('li')!
    expect(card).toHaveClass('border-primary')
    expect(screen.getByRole('heading', { name: 'Free' }).closest('li')).not.toHaveClass('border-primary')
    expect(card.parentElement).toHaveClass('sm:grid-cols-2')
    expect(card.parentElement?.className).not.toContain('grid-cols-3')
  })

  it('shows no Pay button on a current plan that is not on sale, and says why', async () => {
    billing.fetchBilling.mockResolvedValue(data({ plans: [offer('free', { is_default: true, offered: false }), pro, { ...premium, is_current: true, offered: false }] }))
    renderRoute('/supplier/test-supplier/plan')

    const own = (await screen.findByText('This plan is not on sale, so you cannot pay for it or renew it.')).closest('li')!
    expect(within(own).getByRole('heading', { name: 'Premium' })).toBeInTheDocument()
    expect(own).not.toHaveClass('bg-foreground')
    expect(screen.queryByRole('button', { name: /renew|Pay for/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose Pro' })).toBeInTheDocument()
  })

  it('moves the focus into the confirm step and back to its button', async () => {
    billing.fetchBilling.mockResolvedValue(data({ pending_payment: payment() }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')

    const withdraw = await screen.findByRole('button', { name: 'Withdraw' })
    expect(withdraw).not.toHaveFocus()
    await user.click(withdraw)
    const keep = screen.getByRole('button', { name: 'Keep it' })
    expect(keep).toHaveFocus()
    expect(keep).toHaveAccessibleDescription(/Withdraw this payment\?/)
    await user.click(keep)
    expect(screen.getByRole('button', { name: 'Withdraw' })).toHaveFocus()
    expect(billing.withdrawPayment).not.toHaveBeenCalled()
  })

  it('keeps an open checkout when a background refresh fails', async () => {
    billing.fetchBilling.mockResolvedValueOnce(data()).mockRejectedValue(new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/plan')
    await user.click(await screen.findByRole('button', { name: 'Choose Pro' }))
    await user.type(screen.getByLabelText('Reference number (optional)'), 'REF-1')
    window.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(billing.fetchBilling).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText('Server error.')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Reference number (optional)')).toHaveValue('REF-1')
  })

  it('says when a granted plan or a renewal deadline applies', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'past_due', billing_interval: 'monthly', price_amount: '0.00', current_period_start: null, current_period_end: '2026-12-20T15:59:59+00:00', grace_ends_at: '2026-12-27T15:59:59+00:00', cancel_at_period_end: false, granted: true },
      plans: [free, { ...pro, is_current: true }].map((plan) => ({ ...plan, is_current: plan.code === 'pro' })),
    }))
    renderRoute('/supplier/test-supplier/plan')

    expect(await screen.findByText('Given by foreventsPh')).toBeInTheDocument()
    expect(screen.getByText('Renew by 27 Dec 2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel plan' })).not.toBeInTheDocument()
  })

  it('says the plan stays on while a payment is checked, and what withdrawing it does', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      pending_payment: payment(),
      plan_held: true,
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'past_due', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2026-12-20T15:59:59+00:00', grace_ends_at: '2026-12-21T15:59:59+00:00', cancel_at_period_end: false, granted: false },
    }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText('Your plan stays on while foreventsPh checks your payment.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(screen.getByText(/Your plan ends now if you withdraw/)).toBeInTheDocument()
    expect(screen.queryByText(/Renew by/)).not.toBeInTheDocument()
  })

  it('does not ask to renew a plan that is off sale', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'past_due', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2026-12-20T15:59:59+00:00', grace_ends_at: '2026-12-27T15:59:59+00:00', cancel_at_period_end: false, granted: false },
      plans: [{ ...free, is_current: false }, { ...pro, is_current: true, offered: false }],
    }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText('Ends on 27 Dec 2026')).toBeInTheDocument()
    expect(screen.queryByText(/Renew by/)).not.toBeInTheDocument()
  })

  it('does not ask to renew while payments are closed', async () => {
    billing.fetchBilling.mockResolvedValue(data({
      current: { id: 's1', plan: { code: 'pro', name: 'Pro' }, status: 'past_due', billing_interval: 'monthly', price_amount: '199.00', current_period_start: null, current_period_end: '2026-12-20T15:59:59+00:00', grace_ends_at: '2026-12-27T15:59:59+00:00', cancel_at_period_end: false, granted: false },
      plans: [{ ...free, is_current: false }, { ...pro, is_current: true }], payment_instructions: null,
    }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText('Ends on 27 Dec 2026')).toBeInTheDocument()
  })
})

describe('dashboard link to a higher plan and period (WP-4.2, WP-9.21)', () => {
  it('shows one small link about the next plan, beside what is used', async () => {
    billing.fetchBilling.mockResolvedValue(data())
    renderRoute('/supplier/test-supplier/dashboard')
    const plan = await screen.findByRole('region', { name: 'Free plan' })
    expect(await within(plan).findByRole('button', { name: 'See what Pro does' })).toBeInTheDocument()
    expect(screen.queryByText(/₱199/)).not.toBeInTheDocument()
  })

  it('hides the link without an offered higher plan or without payment instructions', async () => {
    billing.fetchBilling.mockResolvedValue(data({ payment_instructions: null }))
    const { unmount } = renderRoute('/supplier/test-supplier/dashboard')
    await waitFor(() => expect(billing.fetchBilling).toHaveBeenCalled())
    await screen.findByText('Numbers appear here once customers visit your profile.')
    expect(screen.queryByRole('button', { name: /^See what/ })).not.toBeInTheDocument()
    unmount()

    billing.fetchBilling.mockResolvedValue(data({ plans: [offer('free', { is_default: true }), pro, { ...premium, is_current: true }] }))
    renderRoute('/supplier/test-supplier/dashboard')
    await waitFor(() => expect(billing.fetchBilling).toHaveBeenCalledTimes(2))
    await screen.findByText('Numbers appear here once customers visit your profile.')
    expect(screen.queryByRole('button', { name: /^See what/ })).not.toBeInTheDocument()
  })

  it('offers only the periods of the plan and falls back to 30 days when refused', async () => {
    billing.fetchBilling.mockResolvedValue(data({ plans: [offer('free', { is_default: true }), { ...pro, is_current: true }, premium] }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/dashboard')

    const period = await screen.findByRole('group', { name: 'Period' })
    expect(within(period).getAllByRole('button').map((b) => b.textContent)).toEqual(['30 days', '90 days'])
    await waitFor(() => expect(getSupplierStats).toHaveBeenCalledWith(ID, 30))
    // The plan changed meanwhile: the server refuses 90 days.
    vi.mocked(getSupplierStats).mockRejectedValueOnce(new ApiError({ message: 'Your plan shows the last 30 days.', status: 422, code: 'VALIDATION_ERROR' }))
    await user.click(within(period).getByRole('button', { name: '90 days' }))
    await waitFor(() => expect(getSupplierStats).toHaveBeenCalledWith(ID, 90))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Last 30 days' })).toBeInTheDocument())
  })
})

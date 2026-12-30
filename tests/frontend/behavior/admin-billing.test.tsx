import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as billing from '@/lib/admin/billing'
import * as taxonomy from '@/lib/taxonomy/api'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/billing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/billing')>()),
  getPlans: vi.fn(), updatePlan: vi.fn(), updateBillingSettings: vi.fn(), savePaymentQr: vi.fn(), removePaymentQr: vi.fn(),
  listPayments: vi.fn(), confirmPayment: vi.fn(), rejectPayment: vi.fn(), refundPayment: vi.fn(), getPaymentSummary: vi.fn(),
  listSubscriptions: vi.fn(), extendSubscription: vi.fn(), endSubscription: vi.fn(), grantSubscription: vi.fn(), changeSubscription: vi.fn(),
  listFeatured: vi.fn(), createFeatured: vi.fn(), endFeatured: vi.fn(),
}))
vi.mock('@/lib/admin/messages-api', () => ({ searchSuppliers: vi.fn().mockResolvedValue([{ id: '01jsupp0000000000000000001', slug: 'bloom-studio', name: 'Bloom Studio' }]) }))
vi.mock('@/lib/taxonomy/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/api')>()), listTaxonomy: vi.fn(), listAdminLocations: vi.fn() }))

const api = vi.mocked(billing)
const limits = { 'portfolio.max_photos': '12', 'service_areas.max': '3', 'analytics.level': 'basic', 'featured.eligible': 'false' }
const catalogue: billing.PlanCatalogue = {
  plans: [
    { code: 'free', name: 'Free', description: null, price_monthly: '0.00', price_annual: null, is_default: true, is_active: true, is_public: true, sort_order: 10, current_subscribers: 0, limits },
    { code: 'pro', name: 'Pro', description: null, price_monthly: '199.00', price_annual: null, is_default: false, is_active: true, is_public: false, sort_order: 20, current_subscribers: 2, limits: { ...limits, 'service_areas.max': '10' } },
  ],
  features: [
    { key: 'portfolio.max_photos', name: 'Portfolio photos', type: 'integer', allowed_values: null },
    { key: 'service_areas.max', name: 'Service areas', type: 'integer', allowed_values: null },
    { key: 'analytics.level', name: 'Analytics level', type: 'enum', allowed_values: ['basic', 'standard', 'advanced'] },
    { key: 'featured.eligible', name: 'Eligible for featured placement', type: 'boolean', allowed_values: null },
  ],
  settings: { payment_instructions: null, subscription_grace_days: 7, featured_week_price: '199.00', featured_week_min_businesses: 8 },
}
const shop = { name: 'Bloom Studio', slug: 'bloom-studio', id: '01jsupp0000000000000000001' }
const payment = (id: string, status: billing.AdminPayment['status']): billing.AdminPayment => ({
  id, plan: { code: 'pro', name: 'Pro' }, billing_interval: 'monthly', amount: '199.00', status, method: 'gcash_manual', payer_reference: 'GC-12345',
  period_start: null, period_end: null, reject_reason: null, refunded_amount: '0.00', refund_reason: null, created_at: '2026-12-20T02:00:00Z', confirmed_at: null, supplier: shop, same_reference: [], take_back_ends_at: null, week: null,
})
const subscription: billing.AdminSubscription = {
  id: '01jsub00000000000000000001', plan: { code: 'pro', name: 'Pro' }, status: 'active', billing_interval: 'monthly', price_amount: '199.00',
  current_period_start: '2026-12-01T00:00:00Z', current_period_end: '2027-01-01T00:00:00Z', grace_ends_at: null, cancel_at_period_end: false, granted: false, ended_at: null,
  supplier: { name: shop.name, slug: shop.slug, id: shop.id },
}
const page = <T,>(data: T[]) => ({ data, meta: { current_page: 1, last_page: 1, per_page: 50, total: data.length } })

beforeEach(() => {
  dismissToast()
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['super_admin'], permissions: ['plans.manage', 'payments.adjust'], suppliers: [] }))
  api.getPlans.mockResolvedValue(catalogue)
  api.listPayments.mockResolvedValue(page([payment('01jpay00000000000000000001', 'pending'), payment('01jpay00000000000000000002', 'confirmed')]))
  api.listSubscriptions.mockResolvedValue(page([subscription]))
  api.listFeatured.mockResolvedValue([])
  api.getPaymentSummary.mockResolvedValue([])
})

describe('admin plans', () => {
  it('saves a plan and keeps the default plan free and offered', async () => {
    const user = userEvent.setup()
    api.updatePlan.mockResolvedValue({ ...catalogue, plans: catalogue.plans.map((plan) => (plan.code === 'pro' ? { ...plan, price_monthly: '249.00' } : plan)) })
    renderRoute('/admin/plans')
    const free = await screen.findByRole('region', { name: 'Free' })
    expect(within(free).getByLabelText('Monthly price (₱)')).toBeDisabled()
    expect(within(free).getByLabelText('Offered to suppliers')).toBeDisabled()
    expect(within(free).getByLabelText('Active')).toBeDisabled()

    const pro = screen.getByRole('region', { name: 'Pro' })
    await user.click(within(pro).getByRole('heading', { name: 'Pro' }))
    expect(within(pro).getByText('2 current subscribers')).toBeInTheDocument()
    const price = within(pro).getByLabelText('Monthly price (₱)')
    await user.clear(price)
    await user.type(price, '249')
    await user.click(within(pro).getByLabelText('Offered to suppliers'))
    const photos = within(pro).getByLabelText('Portfolio photos')
    await user.clear(photos)
    await user.type(photos, '30')
    await user.selectOptions(within(pro).getByLabelText('Analytics level'), 'standard')
    await user.click(within(pro).getByRole('button', { name: 'Save Pro' }))

    // A price reaches suppliers, so the page says what will happen first.
    const dialog = await screen.findByRole('dialog', { name: 'Change the price of Pro?' })
    expect(dialog).toHaveTextContent('Monthly price: from ₱199 to ₱249')
    expect(dialog).toHaveTextContent('Those on it now keep their price when they renew.')
    expect(api.updatePlan).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Change the price' }))
    await waitFor(() => expect(api.updatePlan).toHaveBeenCalledWith('pro', {
      price_monthly: '249', is_public: true, limits: { 'portfolio.max_photos': '30', 'analytics.level': 'standard' },
    }))
    expect(await screen.findByText('Pro saved.')).toBeInTheDocument()
    // The plan stays open and shows what was stored.
    const saved = screen.getByRole('region', { name: 'Pro' })
    expect(saved.querySelector('details')).toHaveAttribute('open')
    expect(within(saved).getByLabelText('Monthly price (₱)')).toHaveValue(249)
    expect(within(saved).getByRole('button', { name: 'Save Pro' })).toBeDisabled()
  })

  it('says what happens before a plan leaves the offer, and saves nothing on cancel', async () => {
    const user = userEvent.setup()
    api.getPlans.mockResolvedValue({ ...catalogue, plans: catalogue.plans.map((plan) => ({ ...plan, is_public: true, is_active: true })) })
    renderRoute('/admin/plans')
    const pro = await screen.findByRole('region', { name: 'Pro' })
    expect(within(pro).getByRole('button', { name: 'Save Pro' })).toBeDisabled()
    await user.click(within(pro).getByLabelText('Offered to suppliers'))
    await user.click(within(pro).getByRole('button', { name: 'Save Pro' }))
    const dialog = await screen.findByRole('dialog', { name: 'Stop offering Pro?' })
    expect(dialog).toHaveTextContent('Suppliers can no longer choose this plan.')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(api.updatePlan).not.toHaveBeenCalled()
  })

  it('asks before a lower limit takes something away, and leaves an unticked limit empty', async () => {
    const user = userEvent.setup()
    api.getPlans.mockResolvedValue({ ...catalogue, plans: catalogue.plans.map((plan) => ({ ...plan, limits: { ...plan.limits, 'portfolio.max_photos': 'unlimited' } })) })
    api.updatePlan.mockResolvedValue(catalogue)
    renderRoute('/admin/plans')
    const pro = await screen.findByRole('region', { name: 'Pro' })
    await user.click(within(pro).getAllByLabelText('Unlimited')[0])
    const photos = within(pro).getByLabelText('Portfolio photos')
    expect(photos).toHaveValue(null)
    expect(photos).toBeRequired()
    await user.click(within(pro).getByRole('button', { name: 'Save Pro' }))
    expect(api.updatePlan).not.toHaveBeenCalled()

    await user.type(photos, '20')
    await user.click(within(pro).getByRole('button', { name: 'Save Pro' }))
    const dialog = await screen.findByRole('dialog', { name: 'Lower the limits of Pro?' })
    expect(dialog).toHaveTextContent('Portfolio photos: from unlimited to 20')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(api.updatePlan).not.toHaveBeenCalled()

    await user.click(within(pro).getByRole('button', { name: 'Save Pro' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Lower and save' }))
    await waitFor(() => expect(api.updatePlan).toHaveBeenCalledWith('pro', { limits: { 'portfolio.max_photos': '20' } }))
  })

  it('uploads, shows and removes the QR code suppliers pay with', async () => {
    const user = userEvent.setup()
    api.savePaymentQr.mockResolvedValue({ ...catalogue, settings: { ...catalogue.settings, payment_qr: 'abc123' } })
    api.removePaymentQr.mockResolvedValue(catalogue)
    renderRoute('/admin/plans')
    const file = new File(['x'], 'qr.png', { type: 'image/png' })
    await user.upload(await screen.findByLabelText('Upload the QR code'), file)
    expect(await screen.findByRole('img', { name: 'The QR code suppliers pay with now' })).toHaveAttribute('src', '/api/v1/admin/billing-settings/payment-qr?v=abc123')
    expect(api.savePaymentQr.mock.calls[0][0]).toBe(file)
    await user.click(screen.getByRole('button', { name: 'Remove QR code' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Remove the QR code?' })).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByLabelText('Upload the QR code')).toBeInTheDocument()
  })

  it('opens the receipt of a waiting payment', async () => {
    const user = userEvent.setup()
    api.listPayments.mockResolvedValue(page([{ ...payment('01jpay00000000000000000001', 'pending'), has_receipt: true }]))
    renderRoute('/admin/payments')
    await user.click(await screen.findByRole('button', { name: 'View receipt: Bloom Studio, Pro, ₱199' }))
    expect(within(screen.getByRole('dialog', { name: 'Receipt' })).getByRole('img')).toHaveAttribute('src', '/api/v1/admin/payments/01jpay00000000000000000001/receipt')
  })

  it('saves the payment instructions the admin enters', async () => {
    const user = userEvent.setup()
    api.updateBillingSettings.mockResolvedValue(catalogue)
    renderRoute('/admin/plans')
    const box = await screen.findByLabelText('Payment instructions')
    expect(box).toHaveValue('')
    await user.type(box, 'GCash 0917 000 0000')
    const fill = async (label: string, value: string) => { await user.clear(screen.getByLabelText(label)); await user.type(screen.getByLabelText(label), value) }
    await fill('Price of a featured week (₱)', '249.5')
    await fill('Businesses a category and town need before weeks are sold', '5')
    await user.click(screen.getByRole('button', { name: 'Save payments setup' }))
    expect(api.updateBillingSettings).toHaveBeenCalledWith({ payment_instructions: 'GCash 0917 000 0000', subscription_grace_days: 7, featured_week_price: '249.5', featured_week_min_businesses: 5 })
  })

  it('shows a starting text for the instructions without ever saving it', async () => {
    const user = userEvent.setup()
    api.updateBillingSettings.mockResolvedValue(catalogue)
    renderRoute('/admin/plans')
    const box = await screen.findByLabelText('Payment instructions')
    expect(box).toHaveAttribute('placeholder', expect.stringContaining('Send the exact amount shown to [business name].\nScan the QR code, or send to GCash [number].'))
    expect(box).toHaveAttribute('placeholder', expect.stringContaining('Need an invoice? [how to ask]'))
    await user.click(screen.getByRole('button', { name: 'Save payments setup' }))
    expect(api.updateBillingSettings).toHaveBeenCalledWith({ payment_instructions: '', subscription_grace_days: 7, featured_week_price: '199.00', featured_week_min_businesses: 8 })
  })
})

describe('admin payments', () => {
  it('confirms with an optional note and rejects only with a reason', async () => {
    const user = userEvent.setup()
    api.confirmPayment.mockResolvedValue(payment('01jpay00000000000000000001', 'confirmed'))
    api.rejectPayment.mockResolvedValue(payment('01jpay00000000000000000001', 'failed'))
    renderRoute('/admin/payments')
    expect(await screen.findAllByText('GC-12345')).toHaveLength(2)
    expect(api.listPayments).toHaveBeenCalledWith('pending', '', 1)

    await user.click(screen.getByRole('button', { name: 'Confirm payment from Bloom Studio' }))
    const confirm = await screen.findByRole('dialog', { name: 'Confirm payment' })
    await user.click(within(confirm).getByRole('button', { name: 'Confirm payment' }))
    expect(api.confirmPayment).toHaveBeenCalledWith('01jpay00000000000000000001', '', undefined, false)
    expect(await screen.findByText('Confirmed the Pro payment from Bloom Studio.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reject payment from Bloom Studio' }))
    const reject = await screen.findByRole('dialog', { name: 'Reject payment' })
    const button = within(reject).getByRole('button', { name: 'Reject payment' })
    expect(button).toBeDisabled()
    await user.type(within(reject).getByLabelText('Reason'), 'No such GCash reference.')
    await user.click(button)
    expect(api.rejectPayment).toHaveBeenCalledWith('01jpay00000000000000000001', 'No such GCash reference.')

    await user.click(screen.getByRole('button', { name: 'Rejected' }))
    await waitFor(() => expect(api.listPayments).toHaveBeenLastCalledWith('failed', '', 1))
  })

  it('asks for the number on the receipt when the supplier typed none, and once more when it was used before', async () => {
    const user = userEvent.setup()
    api.listPayments.mockResolvedValue(page([{ ...payment('01jpay00000000000000000001', 'pending'), payer_reference: null }]))
    api.confirmPayment.mockRejectedValueOnce(new ApiError({ message: 'A payment has the same reference.', status: 409, code: 'REFERENCE_USED' }))
    api.confirmPayment.mockResolvedValue(payment('01jpay00000000000000000001', 'confirmed'))
    renderRoute('/admin/payments')
    await user.click(await screen.findByRole('button', { name: 'Confirm payment from Bloom Studio' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Confirm payment' }))
    expect(dialog.getByRole('button', { name: 'Confirm payment' })).toBeDisabled()
    await user.type(dialog.getByLabelText('Reference number on the receipt'), '9001 234')
    await user.click(dialog.getByRole('button', { name: 'Confirm payment' }))
    expect(api.confirmPayment).toHaveBeenLastCalledWith('01jpay00000000000000000001', '', '9001 234', false)
    expect(await dialog.findByText(/same reference/)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'I compared both, confirm' }))
    expect(api.confirmPayment).toHaveBeenLastCalledWith('01jpay00000000000000000001', '', '9001 234', true)
  })

  it('warns in the row and before confirming when the reference was used before', async () => {
    const user = userEvent.setup()
    api.listPayments.mockResolvedValue(page([{
      ...payment('01jpay00000000000000000001', 'pending'),
      same_reference: [{ supplier: 'Second Studio', status: 'confirmed', created_at: '2026-12-19T02:00:00Z' }],
    }]))
    renderRoute('/admin/payments')
    const warning = 'Same reference as another payment:Second Studio · Confirmed · 19 Dec 2026'
    expect(await screen.findByRole('cell', { name: /Same reference/ })).toHaveTextContent(warning)
    await user.click(screen.getByRole('button', { name: 'Confirm payment from Bloom Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'Confirm payment' })
    expect(dialog).toHaveTextContent(warning)
    expect(within(dialog).getByRole('button', { name: 'Confirm payment' })).toBeEnabled()
  })

  it('searches payments and shows the note, the confirmation date and the refund reason', async () => {
    const user = userEvent.setup()
    api.listPayments.mockResolvedValue(page([{
      ...payment('01jpay00000000000000000002', 'partially_refunded'), confirmed_at: '2026-12-21T02:00:00Z', notes: 'Seen in GCash', refund_reason: 'Paid twice',
    }]))
    renderRoute('/admin/payments')
    const status = await screen.findByRole('cell', { name: /Partly refunded/ })
    expect(status).toHaveTextContent('Confirmed 21 Dec 2026, 10:00 AM')
    expect(status).toHaveTextContent('Note: Seen in GCash')
    expect(status).toHaveTextContent('Refund reason: Paid twice')

    await user.type(screen.getByLabelText('Reference or business'), ' GC-1 {Enter}')
    await waitFor(() => expect(api.listPayments).toHaveBeenLastCalledWith('pending', 'GC-1', 1))
  })

  it('counts waiting payments in the menu, only for admins who may see them', async () => {
    api.listPayments.mockResolvedValue(page([payment('01jpay00000000000000000001', 'pending')]))
    const view = renderRoute('/admin/plans')
    await screen.findByRole('region', { name: 'Pro' })
    expect(api.listPayments).not.toHaveBeenCalled()
    view.unmount()

    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], permissions: ['payments.manage'], suppliers: [] }))
    renderRoute('/admin/payments')
    expect(await within(screen.getByRole('navigation', { name: 'Admin' })).findByRole('link', { name: 'Payments, 1 waiting' })).toBeInTheDocument()
    await screen.findByText('GC-12345')
    expect(api.listPayments).toHaveBeenCalledTimes(1) // the page and the badge share one request

    // A decision refreshes the badge too.
    const user = userEvent.setup()
    api.confirmPayment.mockResolvedValue(payment('01jpay00000000000000000001', 'confirmed'))
    api.listPayments.mockResolvedValue(page([]))
    await user.click(screen.getByRole('button', { name: 'Confirm payment from Bloom Studio' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirm payment' }))
    await waitFor(() => expect(within(screen.getByRole('navigation', { name: 'Admin' })).getByRole('link', { name: 'Payments' })).toBeInTheDocument())
  })

  it('lets a plain admin confirm and reject, and leaves refunds, plan changes and the plan editor to a super admin', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], permissions: ['payments.manage'], suppliers: [] }))
    renderRoute('/admin/payments')
    expect(await screen.findByRole('button', { name: 'Confirm payment from Bloom Studio' })).toBeInTheDocument()
    expect(await screen.findByText(/Only a super admin can refund/)).toBeInTheDocument()
    const subscriptions = await screen.findByRole('table', { name: 'Current subscriptions' })
    expect(within(subscriptions).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Refund payment/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give a plan' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Admin' })).queryByRole('link', { name: 'Plans' })).not.toBeInTheDocument()
    expect(api.getPlans).not.toHaveBeenCalled()
  })

  it('reuses the refund key on retry and makes a new one for a new refund', async () => {
    const user = userEvent.setup()
    api.refundPayment
      .mockRejectedValueOnce(new ApiError({ message: 'Network error', status: null, code: 'NETWORK_ERROR' }))
      .mockResolvedValue(payment('01jpay00000000000000000002', 'partially_refunded'))
    renderRoute('/admin/payments')
    await user.click(await screen.findByRole('button', { name: 'Refund payment from Bloom Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'Refund payment' })
    const amount = within(dialog).getByLabelText(/Amount/)
    expect(amount).toHaveValue(199)
    await user.clear(amount)
    await user.type(amount, '100')
    await user.type(within(dialog).getByLabelText('Reason'), 'Paid twice by mistake.')
    await user.click(within(dialog).getByRole('button', { name: 'Record refund' }))
    expect(await within(dialog).findByText('Network error')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Record refund' }))
    await waitFor(() => expect(api.refundPayment).toHaveBeenCalledTimes(2))

    const [first, second] = api.refundPayment.mock.calls
    expect(first[1]).toEqual({ amount: '100', reason: 'Paid twice by mistake.', idempotency_key: expect.any(String), take_back: false })
    expect(second[1].idempotency_key).toBe(first[1].idempotency_key)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Refund payment from Bloom Studio' }))
    const again = await screen.findByRole('dialog', { name: 'Refund payment' })
    await user.type(within(again).getByLabelText('Reason'), 'Second refund here.')
    await user.click(within(again).getByRole('button', { name: 'Record refund' }))
    await waitFor(() => expect(api.refundPayment).toHaveBeenCalledTimes(3))
    expect(api.refundPayment.mock.calls[2][1].idempotency_key).not.toBe(first[1].idempotency_key)
  })
})

describe('taking time back with a refund (WP-4.7)', () => {
  const openRefund = async (takeBackEndsAt: string | null) => {
    const user = userEvent.setup()
    api.listPayments.mockResolvedValue(page([{ ...payment('01jpay00000000000000000002', 'confirmed'), take_back_ends_at: takeBackEndsAt }]))
    api.refundPayment.mockResolvedValue(payment('01jpay00000000000000000002', 'refunded'))
    renderRoute('/admin/payments')
    await user.click(await screen.findByRole('button', { name: 'Refund payment from Bloom Studio' }))
    return { user, dialog: await screen.findByRole('dialog', { name: 'Refund payment' }) }
  }
  const box = (dialog: HTMLElement) => within(dialog).queryByRole('checkbox', { name: 'Take back the time it paid for' })

  it('offers it ticked for the full amount, and says when the plan then ends', async () => {
    const { user, dialog } = await openRefund('2099-05-01T09:30:00+00:00')
    expect(box(dialog)).toBeChecked()
    expect(box(dialog)).toHaveAccessibleDescription('The plan then ends on 1 May 2099.')
    await user.type(within(dialog).getByLabelText('Reason'), 'Supplier asked')
    await user.click(within(dialog).getByRole('button', { name: 'Record refund' }))
    expect(api.refundPayment).toHaveBeenCalledWith('01jpay00000000000000000002', { amount: '199', reason: 'Supplier asked', idempotency_key: expect.any(String), take_back: true })
  })

  it('reads the payments again after a plan was ended, so the box is not offered with an old date', async () => {
    const user = userEvent.setup()
    api.endSubscription.mockResolvedValue({ ...subscription, status: 'expired' })
    renderRoute('/admin/payments')
    await user.click(await screen.findByRole('button', { name: 'End now: plan of Bloom Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'End plan now' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Business closed')
    const before = api.listPayments.mock.calls.length
    await user.click(within(dialog).getByRole('button', { name: 'End plan now' }))
    await waitFor(() => expect(api.listPayments.mock.calls.length).toBeGreaterThan(before))
  })

  it('says the plan ends today when nothing is left, and sends false once unticked', async () => {
    const { user, dialog } = await openRefund('2020-05-01T09:30:00+00:00')
    expect(box(dialog)).toHaveAccessibleDescription('The plan ends today.')
    await user.click(box(dialog)!)
    await user.type(within(dialog).getByLabelText('Reason'), 'Supplier asked')
    await user.click(within(dialog).getByRole('button', { name: 'Record refund' }))
    expect(api.refundPayment.mock.calls[0][1].take_back).toBe(false)
  })

  it('takes no time back for a smaller amount', async () => {
    const { user, dialog } = await openRefund('2099-05-01T09:30:00+00:00')
    const amount = within(dialog).getByLabelText(/Amount/)
    await user.clear(amount)
    await user.type(amount, '100')
    expect(box(dialog)).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Reason'), 'Supplier asked')
    await user.click(within(dialog).getByRole('button', { name: 'Record refund' }))
    expect(api.refundPayment.mock.calls[0][1]).toMatchObject({ amount: '100', take_back: false })
  })

  it('does not offer it when the time cannot be taken back', async () => {
    const { dialog } = await openRefund(null)
    expect(box(dialog)).not.toBeInTheDocument()
    expect(dialog).toHaveTextContent('A refund does not end the plan; use End now for that.')
  })
})

describe('featured week payments (WP-4.9)', () => {
  const week = (state: NonNullable<billing.AdminPayment['week']>['state'], suggested = '0.00', asked = false) => ({
    category: { name: 'Photography', slug: 'photography' }, location: { name: 'Kabankalan City', slug: 'kabankalan-city' },
    starts_on: '2027-01-11', ends_on: '2027-01-17', state, refund_requested: asked, payment_pending: state === 'waiting', suggested_refund: suggested,
  })
  const bought = (status: billing.AdminPayment['status'], details: ReturnType<typeof week>): billing.AdminPayment => ({ ...payment('01jpay00000000000000000003', status), plan: null, billing_interval: null, week: details })

  it('names the week in the row, before confirming and after it', async () => {
    api.listPayments.mockResolvedValue(page([bought('pending', week('waiting'))]))
    api.confirmPayment.mockResolvedValue(bought('confirmed', week('booked')))
    renderRoute('/admin/payments')
    const row = (await screen.findByText('Photography, Kabankalan City')).closest('tr')!
    expect(row).toHaveTextContent('11 Jan 2027 – 17 Jan 2027')
    expect(row).toHaveTextContent('Place held')
    const user = userEvent.setup()
    await user.click(within(row).getByRole('button', { name: 'Confirm payment from Bloom Studio' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('The week is booked and the supplier is told. Only admins see the note.')
    await user.click(within(dialog).getByRole('button', { name: 'Confirm payment' }))
    expect(await screen.findByText('Confirmed the featured week payment from Bloom Studio.')).toBeInTheDocument()
  })

  it('says before confirming that a started week needs another choice', async () => {
    api.listPayments.mockResolvedValue(page([bought('pending', week('rebook', '199.00'))]))
    renderRoute('/admin/payments')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Confirm payment from Bloom Studio' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('The week has already started, so the supplier chooses another week or a refund. The supplier is told.')
  })

  it('starts the refund at the days lost, lists asked refunds and never offers plan time back', async () => {
    api.listPayments.mockResolvedValue(page([bought('confirmed', week('ended', '113.71', true))]))
    renderRoute('/admin/payments?status=refund_asked')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Refund payment from Bloom Studio' }))
    expect(api.listPayments).toHaveBeenCalledWith('refund_asked', '', 1)
    const dialog = await screen.findByRole('dialog', { name: 'Refund payment' })
    expect(within(dialog).getByLabelText('Amount (₱, at most ₱199)')).toHaveValue(113.71)
    expect(dialog).toHaveTextContent('The amount below is what the supplier lost.')
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
  })
})

describe('income per month (WP-4.7)', () => {
  it('lists paid, refunded and total, and loads again after a refund', async () => {
    api.getPaymentSummary.mockResolvedValue([{ month: '2029-06', paid: '0.00', refunded: '399.00', total: '-399.00', featured: '0.00' }, { month: '2029-05', paid: '798.00', refunded: '0.00', total: '798.00', featured: '199.00' }])
    renderRoute('/admin/payments')
    const table = await screen.findByRole('table', { name: 'Income per month' })
    expect(within(table).getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual(['June 2029₱0₱399-₱399₱0', 'May 2029₱798₱0₱798₱199'])
    expect(screen.getByText('Plans and featured weeks. Not a tax document.')).toBeInTheDocument()

    const user = userEvent.setup()
    api.confirmPayment.mockResolvedValue(payment('01jpay00000000000000000001', 'confirmed'))
    await user.click(screen.getByRole('button', { name: 'Confirm payment from Bloom Studio' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirm payment' }))
    await waitFor(() => expect(api.getPaymentSummary).toHaveBeenCalledTimes(2))
  })

  it('shows its own error with a retry and leaves the payments usable', async () => {
    api.getPaymentSummary.mockRejectedValueOnce(new ApiError({ message: 'Income failed.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/admin/payments')
    const section = (await screen.findByRole('heading', { name: 'Income per month' })).closest('section')!
    expect(await within(section).findByText('Income failed.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm payment from Bloom Studio' })).toBeEnabled()
    api.getPaymentSummary.mockResolvedValue([{ month: '2029-05', paid: '798.00', refunded: '0.00', total: '798.00', featured: '0.00' }])
    await userEvent.setup().click(within(section).getByRole('button', { name: /try again|retry/i }))
    expect(await within(section).findByRole('table')).toBeInTheDocument()
  })
})

describe('admin subscriptions', () => {
  it('offers a change only to another active plan: none for Pro, Pro for a business still on Premium', async () => {
    const premium = { ...catalogue.plans[1], code: 'premium', name: 'Premium', is_active: false }
    api.getPlans.mockResolvedValue({ ...catalogue, plans: [...catalogue.plans, premium] })
    api.listSubscriptions.mockResolvedValue(page([subscription, { ...subscription, id: '01jsub00000000000000000002', plan: { code: 'premium', name: 'Premium' }, supplier: { ...shop, name: 'Second Studio' } }]))
    renderRoute('/admin/payments')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Change plan of Second Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change plan' })
    expect(within(dialog).getAllByRole('option').map((option) => option.textContent)).toEqual(['Pro'])
    expect(screen.queryByRole('button', { name: 'Change plan of Bloom Studio', hidden: true })).not.toBeInTheDocument()
  })

  it('lists ended plans on request, without actions on them', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/payments')
    await screen.findByRole('button', { name: 'Extend Bloom Studio' })
    api.listSubscriptions.mockResolvedValue(page([{ ...subscription, status: 'expired', ended_at: '2026-12-22T02:00:00Z' }]))
    await user.click(screen.getByRole('button', { name: 'All, with ended plans' }))
    expect(await screen.findByText('Ended 22 Dec 2026')).toBeInTheDocument()
    expect(api.listSubscriptions).toHaveBeenLastCalledWith('all', '', 1)
    expect(screen.queryByRole('button', { name: 'Extend Bloom Studio' })).toBeNull()
  })

  it('extends a plan by days with a reason', async () => {
    const user = userEvent.setup()
    api.extendSubscription.mockResolvedValue({ ...subscription, current_period_end: '2027-01-15T00:00:00Z' })
    renderRoute('/admin/payments')
    await user.click(await screen.findByRole('button', { name: 'Extend Bloom Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'Extend plan' })
    const days = within(dialog).getByLabelText('Days to add')
    await user.clear(days)
    await user.type(days, '14')
    await user.type(within(dialog).getByLabelText('Reason'), 'Outage on our side.')
    await user.click(within(dialog).getByRole('button', { name: 'Extend' }))
    expect(api.extendSubscription).toHaveBeenCalledWith(subscription.id, 14, 'Outage on our side.')
    expect(await screen.findByText('Extended Bloom Studio to 15 Jan 2027.')).toBeInTheDocument()
  })

  it('gives a paid plan to a business found by name', async () => {
    const user = userEvent.setup()
    api.grantSubscription.mockResolvedValue(subscription)
    renderRoute('/admin/payments')
    await user.click(await screen.findByRole('button', { name: 'Give a plan' }))
    const form = await screen.findByRole('form', { name: 'Give a plan' })
    await waitFor(() => expect(within(form).getByLabelText('Plan')).toHaveValue('pro'))
    expect(within(form).queryByRole('option', { name: 'Free' })).not.toBeInTheDocument()
    await user.type(within(form).getByLabelText('Find business'), 'bloom')
    await user.click(await within(form).findByRole('button', { name: /^Bloom Studio/ }))
    expect(within(form).getByRole('button', { name: 'Change business, now Bloom Studio' })).toHaveFocus()
    await user.type(within(form).getByLabelText('Reason'), 'Launch partner.')
    await user.click(within(form).getByRole('button', { name: 'Give plan' }))
    expect(api.grantSubscription).toHaveBeenCalledWith({ supplier: 'bloom-studio', plan_code: 'pro', days: 30, reason: 'Launch partner.' })
    expect(await screen.findByText('Gave Pro to Bloom Studio.')).toBeInTheDocument()
  })
})

describe('admin featured', () => {
  const placement: billing.FeaturedPlacement = {
    id: '01jfeat00000000000000000001', supplier: { name: shop.name, slug: shop.slug }, category: { name: 'Photography', slug: 'photography' }, location: null,
    starts_at: '2026-12-24T02:00:00Z', ends_at: '2026-12-31T02:00:00Z', label: 'Featured', payment_reference: 'GC-777', week: null,
  }

  it('marks a week the supplier bought, and leaves a waiting one to the payments', async () => {
    vi.mocked(taxonomy.listTaxonomy).mockResolvedValue([])
    vi.mocked(taxonomy.listAdminLocations).mockResolvedValue([])
    api.listFeatured.mockResolvedValue([{ ...placement, week: 'booked', showing: true }, { ...placement, id: '01jfeat00000000000000000002', week: 'waiting', showing: false }])
    renderRoute('/admin/featured')
    expect(await screen.findAllByText('Bought by the supplier')).toHaveLength(2)
    expect(screen.getByText('Waiting for payment check')).toBeInTheDocument()
    expect(screen.queryByText('Not showing')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open payments' })).toHaveAttribute('href', '/admin/payments')
    await userEvent.setup().click(screen.getByRole('button', { name: 'End featured place of Bloom Studio' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('They paid for this week, so they can choose another one or ask for a refund.')
  })

  it('says when a live placement does not show', async () => {
    vi.mocked(taxonomy.listTaxonomy).mockResolvedValue([])
    vi.mocked(taxonomy.listAdminLocations).mockResolvedValue([])
    const past = { ...placement, starts_at: '2020-01-01T00:00:00Z' }
    api.listFeatured.mockResolvedValue([{ ...past, showing: true }, { ...past, id: '01jfeat00000000000000000002', showing: false }])
    renderRoute('/admin/featured')
    expect(await screen.findAllByText('Live')).toHaveLength(1)
    expect(screen.getByText('Not showing')).toBeInTheDocument()
    expect(screen.getByText(/Plan ended, business not public/)).toBeInTheDocument()
  })

  it('schedules a placement in Manila time and ends one', async () => {
    const user = userEvent.setup()
    vi.mocked(taxonomy.listTaxonomy).mockResolvedValue([{ slug: 'photography', name: 'Photography', description: null, icon_key: null, presentation: 'gallery', is_active: true, sort_order: 1, supplier_count: 1, offline_if_hidden_count: 0, updated_at: null }] satisfies taxonomy.AdminCategory[] as never)
    vi.mocked(taxonomy.listAdminLocations).mockResolvedValue([])
    api.createFeatured.mockResolvedValue(placement)
    api.listFeatured.mockResolvedValueOnce([]).mockResolvedValue([placement])
    api.endFeatured.mockResolvedValue(placement)
    renderRoute('/admin/featured')
    expect(await screen.findByText('No featured places are live or scheduled.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Find business'), 'bloom')
    await user.click(await screen.findByRole('button', { name: /^Bloom Studio/ }))
    await user.selectOptions(await screen.findByLabelText('Category (optional)'), await screen.findByRole('option', { name: 'Photography' }))
    await user.type(screen.getByLabelText('Starts (Manila time)'), '2026-12-24T10:00')
    await user.type(screen.getByLabelText('Ends (Manila time)'), '2026-12-31T10:00')
    await user.selectOptions(screen.getByLabelText('Label'), 'Sponsored')
    expect(screen.getByRole('button', { name: 'Schedule' })).toBeDisabled()
    await user.type(screen.getByLabelText(/^Why this business/), 'Paid for one week')
    await user.type(screen.getByLabelText('Payment reference'), 'GC-777')
    await user.click(screen.getByRole('button', { name: 'Schedule' }))
    expect(api.createFeatured).toHaveBeenCalledWith({
      supplier: 'bloom-studio', category: 'photography', location: null,
      starts_at: '2026-12-24T10:00:00+08:00', ends_at: '2026-12-31T10:00:00+08:00', label: 'Sponsored',
      reason: 'Paid for one week', no_payment: false, payment_reference: 'GC-777',
    })

    await user.click(await screen.findByRole('button', { name: 'End featured place of Bloom Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'End featured place' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Payment returned')
    await user.click(within(dialog).getByRole('button', { name: 'End now' }))
    expect(api.endFeatured).toHaveBeenCalledWith(placement.id, 'Payment returned')
    expect(await screen.findByText('Ended the featured place of Bloom Studio.')).toBeInTheDocument()
  })

  it('needs a payment reference unless the place is marked as given without payment', async () => {
    const user = userEvent.setup()
    vi.mocked(taxonomy.listTaxonomy).mockResolvedValue([])
    vi.mocked(taxonomy.listAdminLocations).mockResolvedValue([])
    renderRoute('/admin/featured')
    const reference = await screen.findByLabelText('Payment reference')
    expect(reference).toBeRequired()
    await user.type(reference, 'GC-777')
    await user.click(screen.getByLabelText('No payment for this place'))
    expect(reference).toBeDisabled()
    expect(reference).toHaveValue('')
  })
})

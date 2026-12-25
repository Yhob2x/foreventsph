import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as messagesApi from '@/lib/inquiry-messages'
import * as supplierApi from '@/lib/supplier/api'
import { fetchBilling, type Billing } from '@/lib/supplier/billing'
import * as repliesApi from '@/lib/supplier/replies'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/inquiry-messages', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/inquiry-messages')>()), sendInquiryMessage: vi.fn(), listInquiryMessages: vi.fn(async () => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: 30, total: 0, can_send: true } })) }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()),
  getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()),
  getInquiries: vi.fn(), updateInquiryStatus: vi.fn(async () => ({})), getLeads: vi.fn(), getLead: vi.fn(),
}))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []), getAlbums: vi.fn(async () => []) }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }))
vi.mock('@/lib/supplier/replies', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/replies')>()), getReplies: vi.fn(), createReply: vi.fn(async () => undefined), updateReply: vi.fn(async () => undefined), deleteReply: vi.fn(async () => undefined) }))

const replies = vi.mocked(repliesApi)
const ID = '01jfake0000000000000000001'
const price = { id: 'r1', title: 'Price', body: 'Hi {name}, full coverage is ₱18,000.' }

const inquiry = (overrides: Partial<supplierApi.SupplierInquiry> = {}): supplierApi.SupplierInquiry => ({
  id: '01jinquiry00000000000000001', contact: { name: 'Ana', email: 'ana@example.test', mobile: null, preferred_method: 'email' },
  event: { type: 'Wedding', date: '2027-06-20', location: null, guest_count: null, budget: null }, message: 'How much?', status: 'viewed', outcome: null,
  viewed_at: null, responded_at: null, closed_at: null, created_at: '2026-12-19T10:00:00+00:00', thread: { total: 0, unread: 0, can_send: true }, full_package: null, ...overrides,
})
const list = (item: supplierApi.SupplierInquiry) => vi.mocked(supplierApi.getInquiries).mockResolvedValue({ data: [item], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })

async function openMessages(user: ReturnType<typeof userEvent.setup>) {
  renderRoute('/supplier/test-supplier/inquiries')
  await user.click(await screen.findByRole('button', { name: /Wedding/ }))
  await user.click(screen.getByRole('button', { name: 'Messages' }))
  return screen.findByLabelText('Write a message')
}
const openReplies = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Saved replies' }))
  return screen.findByRole('dialog', { name: 'Saved replies' })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
  replies.getReplies.mockResolvedValue({ data: [price], meta: { can_use: true, max: 30 } })
  list(inquiry())
})

describe('saved replies (WP-4.8)', () => {
  it('puts the reply after what is already written, with the name, and sends nothing', async () => {
    const user = userEvent.setup()
    const box = await openMessages(user)
    await user.type(box, 'Good day!')
    const dialog = await openReplies(user)
    await user.click(await within(dialog).findByRole('button', { name: 'Use Price' }))

    expect(box).toHaveValue('Good day!\nHi Ana, full coverage is ₱18,000.')
    await waitFor(() => expect(box).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(messagesApi.sendInquiryMessage).not.toHaveBeenCalled()
  })

  it('writes "there" where the name is hidden', async () => {
    list(inquiry({ contact: { name: 'Customer', email: null, mobile: null, preferred_method: null, hidden: true } as supplierApi.SupplierInquiry['contact'] }))
    const user = userEvent.setup()
    const box = await openMessages(user)
    await user.click(await within(await openReplies(user)).findByRole('button', { name: 'Use Price' }))
    expect(box).toHaveValue('Hi there, full coverage is ₱18,000.')
  })

  it('keeps the message when the reply does not fit', async () => {
    const user = userEvent.setup()
    const box = await openMessages(user)
    const long = 'a'.repeat(1990)
    await user.click(box)
    await user.paste(long)
    const dialog = await openReplies(user)
    await user.click(await within(dialog).findByRole('button', { name: 'Use Price' }))
    expect(within(dialog).getByRole('status')).toHaveTextContent('This reply does not fit. Shorten your message first.')
    expect(box).toHaveValue(long)
  })

  it('saving a new reply does not send the message being written', async () => {
    const user = userEvent.setup()
    const box = await openMessages(user)
    await user.type(box, 'Wait')
    const dialog = await openReplies(user)
    await user.click(await within(dialog).findByRole('button', { name: 'Add a reply' }))
    await user.type(within(dialog).getByLabelText('Title'), ' Dates ')
    await user.type(within(dialog).getByLabelText('Reply'), 'We are free.')
    await user.click(within(dialog).getByRole('button', { name: 'Save reply' }))
    await waitFor(() => expect(replies.createReply).toHaveBeenCalledWith(ID, { title: 'Dates', body: 'We are free.' }))
    expect(messagesApi.sendInquiryMessage).not.toHaveBeenCalled()
    expect(box).toHaveValue('Wait')
  })

  it('keeps a reply that was added while the message was being sent', async () => {
    let finish = () => {}
    vi.mocked(messagesApi.sendInquiryMessage).mockReturnValue(new Promise((resolve) => { finish = () => resolve({} as never) }))
    const user = userEvent.setup()
    const box = await openMessages(user)
    await user.type(box, 'Good day!')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    await user.click(await within(await openReplies(user)).findByRole('button', { name: 'Use Price' }))
    finish()
    await waitFor(() => expect(box).toHaveValue('Hi Ana, full coverage is ₱18,000.'))
  })

  it('asks before it deletes a reply', async () => {
    const user = userEvent.setup()
    await openMessages(user)
    const dialog = await openReplies(user)
    await user.click(await within(dialog).findByRole('button', { name: 'Delete Price' }))
    expect(replies.deleteReply).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete' }))
    await waitFor(() => expect(replies.deleteReply).toHaveBeenCalledWith(ID, 'r1'))
  })

  it('only copies for a guest, who is answered outside foreventsPh', async () => {
    list(inquiry({ thread: null }))
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: /Wedding/ }))
    const dialog = await openReplies(user)
    await user.click(await within(dialog).findByRole('button', { name: 'Copy Price' }))
    expect(writeText).toHaveBeenCalledWith('Hi Ana, full coverage is ₱18,000.')
    expect(within(dialog).queryByRole('button', { name: 'Use Price' })).not.toBeInTheDocument()
  })

  it('on Free says it comes with Pro and links to the plans only while they are open', async () => {
    replies.getReplies.mockResolvedValue({ data: [], meta: { can_use: false, max: 30 } })
    const plan = { description: null, price_annual: null, offered: true, limits: { analytics_level: 'basic', featured_eligible: false } }
    const billing: Billing = {
      current: null, current_plan: { code: 'free', name: 'Free' }, pending_payment: null, plan_held: false, payment_instructions: null, payments: [], can_manage: true,
      plans: [{ ...plan, code: 'free', name: 'Free', price_monthly: '0.00', is_default: true, is_current: true }, { ...plan, code: 'pro', name: 'Pro', price_monthly: '399.00', is_default: false, is_current: false }],
    }
    vi.mocked(fetchBilling).mockResolvedValue(billing)
    const user = userEvent.setup()
    await openMessages(user)
    let dialog = await openReplies(user)
    expect(await within(dialog).findByText('Comes with Pro.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('link')).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Add a reply' })).not.toBeInTheDocument()

    vi.mocked(fetchBilling).mockResolvedValue({ ...billing, payment_instructions: 'GCash 09XX' })
    await user.keyboard('{Escape}')
    dialog = await openReplies(user)
    expect(await within(dialog).findByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/supplier/test-supplier/plan')
  })

  it('after the plan ends the replies can be copied and deleted, not used or changed', async () => {
    replies.getReplies.mockResolvedValue({ data: [price], meta: { can_use: false, max: 30 } })
    const user = userEvent.setup()
    await openMessages(user)
    const dialog = await openReplies(user)
    expect(await within(dialog).findByRole('button', { name: 'Copy Price' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Delete Price' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Use Price' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Edit Price' })).not.toBeInTheDocument()
  })
})

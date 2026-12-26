import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/inquiry-messages', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/inquiry-messages')>()), listInquiryMessages: vi.fn(async () => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: 30, total: 0, can_send: true } })) }))
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()), getInquiries: vi.fn(), updateInquiryStatus: vi.fn(), moveInquiryToInbox: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []) }
})

const auth = vi.mocked(authApi)
const supplier = vi.mocked(supplierApi)
const businessId = '01jfake0000000000000000001'

const inquiry: supplierApi.SupplierInquiry = {
  id: '01jinquiry00000000000000001',
  contact: { name: 'Jamie Customer', email: 'jamie@example.test', mobile: '09171234567', preferred_method: 'email' },
  event: { type: 'Wedding', date: '2027-06-20', location: 'Kabankalan City', guest_count: 100, budget: '50000.00' },
  message: 'Please send your available packages.',
  status: 'new',
  outcome: null,
  viewed_at: null,
  responded_at: null,
  closed_at: null,
  created_at: '2026-12-19T10:00:00+00:00',
  thread: null,
  full_package: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(createMe())
  supplier.getInquiries.mockResolvedValue({
    data: [inquiry],
    meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
  })
  supplier.updateInquiryStatus.mockResolvedValue({ ...inquiry, status: 'viewed' })
})

/** Rows open one at a time (owner feedback 2026-12-24); the row button is named by the customer. */
const openRow = async (user: ReturnType<typeof userEvent.setup>, name = 'Jamie Customer') =>
  user.click(await screen.findByRole('button', { name: new RegExp(name) }))

describe('supplier inquiry inbox', () => {
  it('lists inquiries as short rows; opening one shows the details and marks it viewed', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')

    expect(await screen.findByRole('heading', { name: 'Inquiries' })).toBeInTheDocument()
    const row = await screen.findByRole('button', { name: /Jamie Customer/ })
    expect(row).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('jamie@example.test')).not.toBeInTheDocument()
    expect(supplier.updateInquiryStatus).not.toHaveBeenCalled()

    await user.click(row)
    expect(row).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('jamie@example.test')).toBeInTheDocument()
    expect(screen.getByText('Please send your available packages.')).toBeInTheDocument()
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'viewed'))
    // Updated in place, then the supplier can mark the reply.
    expect(await screen.findByRole('button', { name: 'Mark as responded' })).toBeInTheDocument()
    expect(supplier.updateInquiryStatus).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Mark as viewed' })).not.toBeInTheDocument()
  })

  it('keeps the open inquiry and the reply being typed when it no longer fits the filter', async () => {
    const user = userEvent.setup()
    const thread = { total: 1, unread: 1, can_send: true } as supplierApi.SupplierInquiry['thread']
    const page = (data: supplierApi.SupplierInquiry[]) => ({ data, meta: { current_page: 1, last_page: 1, per_page: 20, total: data.length } })
    let viewed = false
    supplier.getInquiries.mockImplementation(async (_id, query) => page(query && 'status' in query && query.status === 'new' && viewed ? [] : [{ ...inquiry, thread, status: viewed ? 'viewed' : 'new' }]))
    supplier.updateInquiryStatus.mockImplementation(async () => { viewed = true; return { ...inquiry, status: 'viewed' } })
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: 'New' }))
    await openRow(user)
    await waitFor(() => expect(viewed).toBe(true))
    // Loading the messages marks them read and refreshes the lists.
    await user.click(screen.getByRole('button', { name: /^Messages/ }))
    await user.type(await screen.findByLabelText('Write a message'), 'Yes, we are free')
    await waitFor(() => expect(supplier.getInquiries).toHaveBeenCalledWith(businessId, { inquiry: inquiry.id }))
    expect(screen.getByLabelText('Write a message')).toHaveValue('Yes, we are free')
  })

  it('says that contact details are hidden while the business is suspended', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, contact: { name: 'Customer', email: null, mobile: null, preferred_method: null, hidden: true } }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user, 'Customer')
    expect(screen.getAllByText('Hidden while your business is suspended')).toHaveLength(2)
    expect(screen.queryByText('Not provided')).toBeNull()
  })

  it('says when a linked inquiry is gone and offers the whole list', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockImplementation(async (_id, query) => (query && 'inquiry' in query && query.inquiry
      ? { data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } }
      : { data: [inquiry], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } }))
    renderRoute('/supplier/test-supplier/inquiries?inquiry=01jgone0000000000000000001')
    expect(await screen.findByText('This inquiry is no longer available.')).toBeInTheDocument()
    expect(screen.queryByText('No inquiries yet')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show all inquiries' }))
    expect(await screen.findByRole('button', { name: /Jamie Customer/ })).toBeInTheDocument()
  })

  it('shows inquiries the spam check held back, and moves one to the inbox', async () => {
    supplier.getInquiries.mockResolvedValue({ data: [inquiry], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1, filtered: 1 } })
    supplier.moveInquiryToInbox.mockResolvedValue(inquiry)
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: 'Filtered (1)' }))
    await waitFor(() => expect(supplier.getInquiries).toHaveBeenLastCalledWith(businessId, { status: undefined, page: 1, filtered: true }))
    await openRow(user)
    expect(supplier.updateInquiryStatus).not.toHaveBeenCalled() // reading it tells the sender nothing
    expect(screen.queryByRole('button', { name: 'Close as spam' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Move to inbox' }))
    await waitFor(() => expect(supplier.moveInquiryToInbox).toHaveBeenCalledWith(businessId, inquiry.id))
    await waitFor(() => expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true'))
  })

  it('goes back to the first page of the inbox after moving one there', async () => {
    supplier.getInquiries.mockImplementation(async (_id, query) => ({ data: [inquiry], meta: { current_page: (query as { page?: number }).page ?? 1, last_page: 2, per_page: 20, total: 21, filtered: 21 } }))
    supplier.moveInquiryToInbox.mockResolvedValue(inquiry)
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: 'Filtered (21)' }))
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await screen.findByText('Page 2 of 2')
    await openRow(user)
    await user.click(screen.getByRole('button', { name: 'Move to inbox' }))
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('asks before closing a row that holds a message being written', async () => {
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, status: 'viewed', thread: { total: 0, unread: 0, can_send: true } }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    await user.click(screen.getByRole('button', { name: 'Messages' }))
    await user.type(await screen.findByLabelText('Write a message'), 'We are free')
    await openRow(user)
    expect(ask).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Write a message')).toHaveValue('We are free')
    ask.mockReturnValue(true)
    await openRow(user)
    expect(screen.queryByLabelText('Write a message')).not.toBeInTheDocument()
    ask.mockRestore()
  })

  it('does not mark an inquiry viewed again', async () => {
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, status: 'viewed' }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    await user.click(await screen.findByRole('button', { name: 'Mark as responded' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'responded', undefined))
    expect(supplier.updateInquiryStatus).not.toHaveBeenCalledWith(businessId, inquiry.id, 'viewed')
  })

  it('closes junk as spam in one step, after asking in a dialog', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    await user.click(await screen.findByRole('button', { name: 'Close as spam' }))
    const dialog = await screen.findByRole('dialog', { name: 'Close as spam' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(supplier.updateInquiryStatus).not.toHaveBeenCalledWith(businessId, inquiry.id, 'closed', 'spam')
    await user.click(screen.getByRole('button', { name: 'Close as spam' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Close as spam' })).getByRole('button', { name: 'Close as spam' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'closed', 'spam'))
  })

  it('closes in one step with the outcome, recording a reply made outside foreventsPh first', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, status: 'viewed' }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    await user.click(await screen.findByRole('button', { name: 'Close inquiry' }))
    const booked = screen.getByRole('button', { name: 'Hired' })
    await user.click(booked)
    expect(booked).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('checkbox', { name: 'I already replied to this customer' }))
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenLastCalledWith(businessId, inquiry.id, 'closed', 'booked'))
    expect(supplier.updateInquiryStatus.mock.calls.map((call) => call[2])).toEqual(['responded', 'closed'])
  })

  it('marks an open inquiry whose event has passed and asks for the result', async () => {
    const user = userEvent.setup()
    const past = { ...inquiry.event, date: '2026-01-05' }
    supplier.getInquiries.mockResolvedValue({
      data: [
        { ...inquiry, status: 'viewed', event: past },
        { ...inquiry, id: '01jinquiry00000000000000002', status: 'closed', outcome: 'booked', event: past },
        { ...inquiry, id: '01jinquiry00000000000000003', status: 'viewed', event: { ...past, date: '2999-01-05' } },
      ],
      meta: { current_page: 1, last_page: 1, per_page: 20, total: 3 },
    })
    renderRoute('/supplier/test-supplier/inquiries')
    const [passed, closed, coming] = await screen.findAllByRole('button', { name: /Jamie Customer/ })
    expect(passed).toHaveTextContent('Event passed')
    expect(closed).not.toHaveTextContent('Event passed')
    expect(coming).not.toHaveTextContent('Event passed')
    await user.click(passed)
    expect(screen.getByText(/Were you hired\?/)).toBeInTheDocument()
    await user.click(coming)
    expect(screen.queryByText(/Were you hired\?/)).not.toBeInTheDocument()
  })

  it('closes without an outcome when none is picked, and shows a recorded outcome in sentence case', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({
      data: [{ ...inquiry, status: 'responded' }, { ...inquiry, id: '01jinquiry00000000000000002', status: 'closed', outcome: 'not_booked' }],
      meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 },
    })
    renderRoute('/supplier/test-supplier/inquiries')
    const [responded, closed] = await screen.findAllByRole('button', { name: /Jamie Customer/ })
    await user.click(closed)
    expect(await screen.findByText('Outcome: Not hired')).toBeInTheDocument()
    await user.click(responded)
    expect(screen.queryByText('Outcome: Not hired')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    // Already marked as responded, so there is nothing to ask.
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'closed', undefined))
    expect(supplier.updateInquiryStatus).toHaveBeenCalledTimes(1)
  })

  it('filters by status and asks the API for that status', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await screen.findByText('Jamie Customer')
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')

    supplier.getInquiries.mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })
    await user.click(screen.getByRole('button', { name: 'Responded' }))
    await waitFor(() => expect(supplier.getInquiries).toHaveBeenLastCalledWith(businessId, { status: 'responded', page: 1 }))
    expect(await screen.findByRole('heading', { name: 'No responded inquiries' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Responded' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says plainly when the inbox is empty, with no verification step', async () => {
    supplier.getInquiries.mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })
    renderRoute('/supplier/test-supplier/inquiries')
    expect(await screen.findByText('When a customer sends an inquiry, it appears here.')).toBeInTheDocument()
    expect(screen.queryByText(/contact verification/i)).not.toBeInTheDocument()
  })

  it('only the card being updated waits; the others stay usable', async () => {
    const user = userEvent.setup()
    const viewed = { ...inquiry, status: 'viewed' as const }
    const second = { ...viewed, id: '01jinquiry00000000000000002', contact: { ...inquiry.contact, name: 'Riley Planner' } }
    supplier.getInquiries.mockResolvedValue({ data: [viewed, second], meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 } })
    supplier.updateInquiryStatus.mockReturnValue(new Promise(() => {}))
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    await user.click(screen.getByRole('button', { name: 'Mark as responded' }))
    expect(await screen.findByRole('button', { name: 'Updating…' })).toBeDisabled()
    await openRow(user, 'Riley Planner')
    expect(screen.getByRole('button', { name: 'Mark as responded' })).toBeEnabled()
  })

  it('pages through the inbox when the API has more than one page', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [inquiry], meta: { current_page: 1, last_page: 2, per_page: 20, total: 21 } })
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() => expect(supplier.getInquiries).toHaveBeenLastCalledWith(businessId, { status: undefined, page: 2 }))
  })
})

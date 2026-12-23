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
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()), getInquiries: vi.fn(), updateInquiryStatus: vi.fn() }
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

describe('supplier inquiry inbox', () => {
  it('shows verified customer details and marks a new inquiry viewed once it is seen', async () => {
    renderRoute('/supplier/test-supplier/inquiries')

    expect(await screen.findByRole('heading', { name: 'Inquiries' })).toBeInTheDocument()
    expect(await screen.findByText('Jamie Customer')).toBeInTheDocument()
    expect(screen.getByText('jamie@example.test')).toBeInTheDocument()
    expect(screen.getByText('Please send your available packages.')).toBeInTheDocument()
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'viewed'))
    // Updated in place, then the supplier can mark the reply.
    expect(await screen.findByRole('button', { name: 'Mark as responded' })).toBeInTheDocument()
    expect(supplier.updateInquiryStatus).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Mark as viewed' })).not.toBeInTheDocument()
  })

  it('does not mark an inquiry viewed again', async () => {
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, status: 'viewed' }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: 'Mark as responded' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'responded', undefined))
    expect(supplier.updateInquiryStatus).not.toHaveBeenCalledWith(businessId, inquiry.id, 'viewed')
  })

  it('closes junk as spam in one step, after asking in a dialog', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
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
    await user.click(await screen.findByRole('button', { name: 'Close' }))
    const booked = screen.getByRole('button', { name: 'Hired' })
    await user.click(booked)
    expect(booked).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('checkbox', { name: 'I already replied to this customer' }))
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenLastCalledWith(businessId, inquiry.id, 'closed', 'booked'))
    expect(supplier.updateInquiryStatus.mock.calls.map((call) => call[2])).toEqual(['responded', 'closed'])
  })

  it('closes without an outcome when none is picked, and shows a recorded outcome in sentence case', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({
      data: [{ ...inquiry, status: 'responded' }, { ...inquiry, id: '01jinquiry00000000000000002', status: 'closed', outcome: 'not_booked' }],
      meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 },
    })
    renderRoute('/supplier/test-supplier/inquiries')
    expect(await screen.findByText('Outcome: Not hired')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close' }))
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
    await screen.findByText('Riley Planner')
    const [first, other] = screen.getAllByRole('button', { name: 'Mark as responded' })
    await user.click(first)
    expect(await screen.findByRole('button', { name: 'Updating…' })).toBeDisabled()
    expect(other).toBeEnabled()
  })

  it('pages through the inbox when the API has more than one page', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [inquiry], meta: { current_page: 1, last_page: 2, per_page: 20, total: 21 } })
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() => expect(supplier.getInquiries).toHaveBeenLastCalledWith(businessId, { status: undefined, page: 2 }))
  })
})

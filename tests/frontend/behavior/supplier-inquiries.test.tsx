import { screen, waitFor } from '@testing-library/react'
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
    expect(supplier.updateInquiryStatus).toHaveBeenCalledTimes(1)
    // It stays open and moves on: one step to close with an outcome.
    expect(await screen.findByRole('button', { name: 'Close inquiry' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as responded' })).toBeInTheDocument()
    // The tab shows how many are new (same count as the dashboard).
    expect(await screen.findByRole('tab', { name: 'Inquiries, 1 new' })).toBeInTheDocument()
    expect(supplier.getInquiries).toHaveBeenCalledWith(businessId, { status: 'new' })
  })

  it('closes a viewed inquiry in one step with its outcome', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, status: 'viewed' }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    renderRoute('/supplier/test-supplier/inquiries')

    await openRow(user)
    await user.click(await screen.findByRole('button', { name: 'Not booked' }))
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'closed', 'not_booked'))
    expect(supplier.updateInquiryStatus).toHaveBeenCalledTimes(1)
  })

  it('closes junk as spam in one step, after asking', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, status: 'viewed' }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    await user.click(await screen.findByRole('button', { name: 'Close as spam' }))
    expect(supplier.updateInquiryStatus).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Close as spam' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'closed', 'spam'))
    confirm.mockRestore()
  })

  it('records the optional outcome picked when closing a responded inquiry', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [{ ...inquiry, status: 'responded' }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    const booked = await screen.findByRole('button', { name: 'Booked' })
    await user.click(booked)
    expect(booked).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'closed', 'booked'))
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
    expect(await screen.findByText('Outcome: Not booked')).toBeInTheDocument()
    await user.click(responded)
    expect(screen.queryByText('Outcome: Not booked')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(businessId, inquiry.id, 'closed', undefined))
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
    const second = { ...inquiry, id: '01jinquiry00000000000000002', contact: { ...inquiry.contact, name: 'Riley Planner' } }
    const viewed = { ...inquiry, status: 'viewed' as const }
    supplier.getInquiries.mockResolvedValue({ data: [viewed, { ...second, status: 'viewed' }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 } })
    supplier.updateInquiryStatus.mockReturnValue(new Promise(() => {}))
    renderRoute('/supplier/test-supplier/inquiries')
    await openRow(user)
    await user.click(screen.getByRole('button', { name: 'Close inquiry' }))
    expect(await screen.findByRole('button', { name: 'Updating…' })).toBeDisabled()
    await openRow(user, 'Riley Planner')
    expect(screen.getByRole('button', { name: 'Close inquiry' })).toBeEnabled()
  })

  it('pages through the inbox when the API has more than one page', async () => {
    const user = userEvent.setup()
    supplier.getInquiries.mockResolvedValue({ data: [inquiry], meta: { current_page: 1, last_page: 2, per_page: 20, total: 21 } })
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() => expect(supplier.getInquiries).toHaveBeenLastCalledWith(businessId, { status: undefined, page: 2 }))
  })
})

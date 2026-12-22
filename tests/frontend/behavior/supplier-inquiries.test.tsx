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
  it('shows verified customer details and the inquiry status action', async () => {
    renderRoute('/supplier/test-supplier/inquiries')

    expect(await screen.findByRole('heading', { name: 'Inquiries' })).toBeInTheDocument()
    expect(await screen.findByText('Jamie Customer')).toBeInTheDocument()
    expect(screen.getByText('jamie@example.test')).toBeInTheDocument()
    expect(screen.getByText('Please send your available packages.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as viewed' })).toBeInTheDocument()
  })

  it('sends the forward-only status change to the API', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')

    await user.click(await screen.findByRole('button', { name: 'Mark as viewed' }))

    await waitFor(() => expect(supplier.updateInquiryStatus).toHaveBeenCalledWith(
      businessId,
      inquiry.id,
      'viewed',
    ))
  })
})

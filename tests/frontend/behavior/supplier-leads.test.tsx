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
  return { ...actual, getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()), getLeads: vi.fn(), getLead: vi.fn(), declineLead: vi.fn() }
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
const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1 }

const lead: supplierApi.SupplierLead = {
  id: '01jlead00000000000000000001',
  status: 'delivered',
  category: 'Photography',
  event_type: 'Birthday',
  event_date: '2027-02-14',
  location: 'City of Kabankalan',
  guest_count: 100,
  budget_band: '₱30,000–₱49,999',
  requested_services: ['Photography', 'Catering'],
  notes: 'Garden party in the afternoon',
  received_at: '2026-12-23T08:00:00+08:00',
  viewed_at: null,
  declined_at: null,
  decline_reason: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(createMe())
  supplier.getLeads.mockResolvedValue({ data: [lead], meta })
  supplier.getLead.mockResolvedValue({ ...lead, status: 'viewed' })
  supplier.declineLead.mockResolvedValue({ ...lead, status: 'declined', decline_reason: 'not_available' })
})

describe('supplier lead inbox', () => {
  it('is a profile tab and lists leads with status badges and the privacy line', async () => {
    renderRoute('/supplier/test-supplier/leads')
    expect(await screen.findByRole('heading', { name: 'Leads' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Leads' })).toHaveAttribute('aria-current', 'page')
    const list = await screen.findByRole('list', { name: 'Leads' })
    expect(within(list).getByText('Photography · Birthday')).toBeInTheDocument()
    expect(within(list).getByText('New')).toBeInTheDocument()
    expect(screen.getByText(/Customer contact details are shared only if the customer chooses you\./)).toBeInTheDocument()
    expect(supplier.getLeads).toHaveBeenCalledWith(businessId, { status: undefined, page: 1 })
  })

  it('opens a lead (marking it viewed) and shows only the limited event details', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await waitFor(() => expect(supplier.getLead).toHaveBeenCalledWith(businessId, lead.id))
    const detail = screen.getByRole('region', { name: 'Lead details' })
    expect(await within(detail).findByText('Viewed')).toBeInTheDocument()
    expect(within(detail).getByText('₱30,000–₱49,999')).toBeInTheDocument()
    expect(within(detail).getByText('Photography, Catering')).toBeInTheDocument()
    expect(within(detail).getByText('Garden party in the afternoon')).toBeInTheDocument()
    expect(within(detail).queryByText(/Email|Mobile/)).not.toBeInTheDocument()
  })

  it('declines through the dialog with an optional reason', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await user.click(await screen.findByRole('button', { name: 'Decline' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Declining is free/)).toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText(/Reason/), 'not_available')
    supplier.getLead.mockResolvedValue({ ...lead, status: 'declined', decline_reason: 'not_available' }) // the server's state after the decline
    await user.click(within(dialog).getByRole('button', { name: 'Decline lead' }))
    await waitFor(() => expect(supplier.declineLead).toHaveBeenCalledWith(businessId, lead.id, 'not_available'))
    expect(await screen.findByText('You declined this lead: not available on that date.')).toBeInTheDocument()
  })

  it('filters by status and says plainly when there are none', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    await screen.findByRole('list', { name: 'Leads' })
    supplier.getLeads.mockResolvedValue({ data: [], meta: { ...meta, total: 0 } })
    await user.click(screen.getByRole('button', { name: 'Declined' }))
    await waitFor(() => expect(supplier.getLeads).toHaveBeenLastCalledWith(businessId, { status: 'declined', page: 1 }))
    expect(await screen.findByRole('heading', { name: 'No declined leads' })).toBeInTheDocument()
  })
})

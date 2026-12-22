import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as eventRequests from '@/lib/public/event-requests'
import * as proposals from '@/lib/public/proposals'
import type { MyProposal } from '@/lib/public/proposals'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/system/health', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/system/health')>()), fetchHealth: vi.fn(() => new Promise(() => {})) }))
vi.mock('@/lib/public/event-requests', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/event-requests')>()), listMyEventRequests: vi.fn() }))
vi.mock('@/lib/public/proposals', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/public/proposals')>()),
  listMyProposals: vi.fn(), getMyProposal: vi.fn(), declineMyProposal: vi.fn(),
}))

const requestId = '01jrequest0000000000000001'
const proposal: MyProposal = {
  id: '01jprop0000000000000000001',
  event_request_id: requestId,
  status: 'sent',
  can_decline: true,
  category: { slug: 'photography', name: 'Photography' },
  supplier: { name: 'Lens Studio', slug: 'lens-studio', logo_url: null, verified: true },
  title: 'Birthday coverage',
  summary: 'Six hours, two shooters.',
  items: [{ description: 'Coverage', quantity: '1.00', unit_price: '15000.00', line_total: '15000.00' }],
  total_amount: '15000.00',
  currency: 'PHP',
  valid_until: '2027-01-31',
  terms_note: '50% down payment.',
  sent_at: '2026-12-23T08:00:00+08:00',
  viewed_at: null,
  declined_at: null,
  decline_reason: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
})

describe('customer proposals (WP-3.3)', () => {
  it('lists received proposals per category on the event request', async () => {
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue({
      data: [{
        id: requestId, status: 'open', can_cancel: true, event_type: { slug: 'birthday', name: 'Birthday' }, event_date: '2027-02-14',
        location: { slug: 'kabankalan-city', name: 'City of Kabankalan' }, guest_count: 100, budget_total: null,
        categories: [{ slug: 'photography', name: 'Photography' }], notes: null, suppliers_found: 1, suppliers_declined: 0,
        unmatched_categories: [], created_at: '2026-12-23T08:00:00+08:00',
      }],
      meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
    })
    vi.mocked(proposals.listMyProposals).mockResolvedValue([proposal])
    renderRoute('/account/event-requests')
    const group = await screen.findByRole('region', { name: 'Photography proposals' })
    expect(within(group).getByText('Lens Studio')).toBeInTheDocument()
    expect(within(group).getByText('Verified')).toBeInTheDocument()
    expect(within(group).getByText('₱15,000 · Valid until Jan 31, 2027')).toBeInTheDocument()
    expect(within(group).getByRole('link', { name: 'View proposal' })).toHaveAttribute('href', `/account/proposals/${proposal.id}`)
    expect(proposals.listMyProposals).toHaveBeenCalledWith(requestId)
  })

  it('shows the proposal read-only and declines it through the dialog', async () => {
    const user = userEvent.setup()
    vi.mocked(proposals.getMyProposal).mockResolvedValue({ ...proposal, status: 'viewed' })
    vi.mocked(proposals.declineMyProposal).mockResolvedValue({ ...proposal, status: 'declined', can_decline: false })
    renderRoute(`/account/proposals/${proposal.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Birthday coverage' })).toBeInTheDocument()
    expect(screen.getByText('Viewed')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Proposal items' })).toHaveTextContent('Coverage')
    expect(screen.getByText(/Confirm prices and payment directly with the supplier/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /accept|book/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Decline proposal' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/Reason/), 'Chose another studio')
    await user.click(within(dialog).getByRole('button', { name: 'Decline proposal' }))
    await waitFor(() => expect(proposals.declineMyProposal).toHaveBeenCalledWith(proposal.id, 'Chose another studio'))
    expect(await screen.findByText('You declined this proposal.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Decline proposal' })).not.toBeInTheDocument()
  })
})

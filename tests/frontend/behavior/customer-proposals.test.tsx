import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as eventRequests from '@/lib/public/event-requests'
import * as messages from '@/lib/inquiry-messages'
import * as proposals from '@/lib/public/proposals'
import type { MyProposal } from '@/lib/public/proposals'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/system/health', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/system/health')>()), fetchHealth: vi.fn(() => new Promise(() => {})) }))
vi.mock('@/lib/public/event-requests', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/event-requests')>()), listMyEventRequests: vi.fn() }))
vi.mock('@/lib/public/proposals', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/public/proposals')>()),
  listMyProposals: vi.fn(), getMyProposal: vi.fn(), declineMyProposal: vi.fn(), acceptMyProposal: vi.fn(), shareMyContact: vi.fn(),
}))

vi.mock('@/lib/inquiry-messages', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/inquiry-messages')>()), listInquiryMessages: vi.fn(), sendInquiryMessage: vi.fn() }))

const requestId = '01jrequest0000000000000001'
const proposal: MyProposal = {
  id: '01jprop0000000000000000001',
  event_request_id: requestId,
  status: 'sent',
  can_decline: true,
  can_accept: true,
  contact_shared_at: null,
  can_share_contact: true,
  category: { slug: 'photography', name: 'Photography' },
  supplier: { name: 'Lens Studio', slug: 'lens-studio', listed: true, logo_url: null, verified: true },
  applied: false,
  title: 'Birthday coverage',
  summary: 'Six hours, two shooters.',
  exclusions: 'Travel outside Kabankalan',
  availability: 'available',
  photos: [{ id: '01jphoto00000000000000001', url: 'https://example.test/a.webp', srcset: null, alt_text: 'Cake table', caption: null }],
  items: [{ description: 'Coverage', quantity: '1.00', unit_price: '15000.00', line_total: '15000.00' }],
  total_amount: '15000.00',
  currency: 'PHP',
  valid_until: '2027-01-31',
  terms_note: '50% down payment.',
  sent_at: '2026-12-23T08:00:00+08:00',
  viewed_at: null,
  accepted_at: null,
  declined_at: null,
  decline_reason: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
})

const eventRequestPage = () => {
  vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue({
      data: [{
        id: requestId, status: 'open', can_cancel: true, event_type: { slug: 'birthday', name: 'Birthday' }, event_date: '2027-02-14',
        location: { slug: 'kabankalan-city', name: 'City of Kabankalan' }, guest_count: 100, budget_total: null,
        categories: [{ slug: 'photography', name: 'Photography' }], notes: null, suppliers_found: 1, suppliers_declined: 0, applications: 0, open_to_applications: false,
        unmatched_categories: [], declined_categories: [], created_at: '2026-12-23T08:00:00+08:00',
      }],
      meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
  })
}
const rival: MyProposal = {
  ...proposal, id: '01jprop0000000000000000002', supplier: { name: 'Flash Co', slug: 'flash-co', listed: true, logo_url: null, verified: false },
  title: 'Party package', total_amount: '12000.00', valid_until: '2027-01-20',
  items: [{ description: 'Photos', quantity: '1.00', unit_price: '12000.00', line_total: '12000.00' }, { description: 'Album', quantity: '2.00', unit_price: '0.00', line_total: '0.00' }],
}

describe('questions about an offer (WP-8.3)', () => {
  const thread = { data: [], meta: { current_page: 1, last_page: 1, per_page: 30, total: 0, can_send: true } }

  it('asks a question from the proposal and says that contact details stay hidden', async () => {
    const user = userEvent.setup()
    vi.mocked(proposals.getMyProposal).mockResolvedValue({ ...proposal, thread: { total: 0, unread: 0, can_send: true } })
    vi.mocked(messages.listInquiryMessages).mockResolvedValue(thread)
    vi.mocked(messages.sendInquiryMessage).mockResolvedValue({ id: 'm1', from: 'customer', body: 'Is the album included?', removed: false, created_at: null })
    renderRoute(`/account/proposals/${proposal.id}`)
    await user.click(await screen.findByRole('button', { name: 'Ask a question' }))
    const region = await screen.findByRole('region', { name: 'Messages with Lens Studio' })
    expect(within(region).getByText(/stay hidden until you share your contact/)).toBeInTheDocument()
    await user.type(within(region).getByLabelText('Write a message'), 'Is the album included?')
    await user.click(within(region).getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(messages.sendInquiryMessage).toHaveBeenCalledWith({ side: 'customer', proposal: proposal.id }, 'Is the album included?'))
  })

  it('has no messages on an offer that ended without any, and closes the box when the offer is over', async () => {
    vi.mocked(proposals.getMyProposal).mockResolvedValue({ ...proposal, status: 'declined', can_decline: false, can_accept: false, thread: null })
    const { unmount } = renderRoute(`/account/proposals/${proposal.id}`)
    await screen.findByRole('heading', { name: proposal.title })
    expect(screen.queryByRole('button', { name: /question|Messages/ })).not.toBeInTheDocument()
    unmount()
    vi.mocked(proposals.getMyProposal).mockResolvedValue({ ...proposal, status: 'declined', can_decline: false, can_accept: false, thread: { total: 1, unread: 0, can_send: false } })
    vi.mocked(messages.listInquiryMessages).mockResolvedValue({ data: [{ id: 'm1', from: 'supplier', body: 'Hello', removed: false, created_at: null }], meta: { ...thread.meta, total: 1, can_send: false } })
    renderRoute(`/account/proposals/${proposal.id}`)
    expect(await screen.findByText('This offer no longer takes messages.')).toBeInTheDocument()
  })

  it('shows new messages next to the offer in the comparison', async () => {
    eventRequestPage()
    vi.mocked(proposals.listMyProposals).mockResolvedValue([{ ...proposal, thread: { total: 3, unread: 2, can_send: true } }])
    renderRoute('/account/event-requests')
    expect(await screen.findByRole('link', { name: '2 new messages' })).toHaveAttribute('href', `/account/proposals/${proposal.id}`)
  })
})

describe('customer proposals (WP-3.3, WP-3.4)', () => {
  it('compares proposals side by side per service: one column each, rows supplier, total, inclusions, validity, actions', async () => {
    eventRequestPage()
    vi.mocked(proposals.listMyProposals).mockResolvedValue([proposal, rival])
    renderRoute('/account/event-requests')
    const group = await screen.findByRole('region', { name: 'Photography proposals' })
    const table = within(group).getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      expect.stringContaining('Lens Studio'), expect.stringContaining('Flash Co'),
    ])
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Supplier', 'Total', 'Inclusions', 'Not included', 'Free on the date', 'Valid until', 'Status', 'Actions'])
    expect(within(table).getByText('₱15,000')).toBeInTheDocument()
    expect(within(table).getByText('₱12,000')).toBeInTheDocument()
    expect(within(table).getByText('Album × 2')).toBeInTheDocument()
    expect(within(table).getAllByText('They say yes')).toHaveLength(2)
    expect(within(table).getByText('31 Jan 2027')).toBeInTheDocument()
    expect(within(table).getAllByRole('link', { name: 'View proposal' })[0]).toHaveAttribute('href', `/account/proposals/${proposal.id}`)
    expect(within(table).getAllByRole('button', { name: 'Accept' })).toHaveLength(2)
    expect(within(group).queryByText(/book/i)).not.toBeInTheDocument()
    expect(proposals.listMyProposals).toHaveBeenCalledWith(requestId)
  })

  it('shows an offer when only an applicant answered, and says so', async () => {
    eventRequestPage()
    const page = await eventRequests.listMyEventRequests(1)
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue({ ...page, data: [{ ...page.data[0], suppliers_found: 0, applications: 1 }] })
    vi.mocked(proposals.listMyProposals).mockResolvedValue([{ ...proposal, applied: true }])
    renderRoute('/account/event-requests')
    const group = await screen.findByRole('region', { name: 'Photography proposals' })
    expect(within(group).getByText('Applied to your request')).toBeInTheDocument()
  })

  it('accepts only after ticking the consent and says it is not a booking', async () => {
    const user = userEvent.setup()
    eventRequestPage()
    vi.mocked(proposals.listMyProposals).mockResolvedValue([proposal, rival])
    vi.mocked(proposals.acceptMyProposal).mockResolvedValue({ ...proposal, status: 'accepted', can_accept: false, can_decline: false, contact_shared_at: '2026-12-23T09:00:00+08:00' })
    renderRoute('/account/event-requests')
    const group = await screen.findByRole('region', { name: 'Photography proposals' })
    await user.click(within(group).getAllByRole('button', { name: 'Accept' })[0])
    const dialog = await screen.findByRole('dialog', { name: "Accept Lens Studio's proposal?" })
    expect(within(dialog).getByText('This is not a booking or payment. You and the supplier agree the details directly.')).toBeInTheDocument()
    expect(within(dialog).getByText(/Other suppliers will not/)).toBeInTheDocument()
    const confirm = within(dialog).getByRole('button', { name: 'Accept proposal' })
    expect(confirm).toBeDisabled()
    await user.click(within(dialog).getByRole('checkbox', { name: /with Lens Studio\./ }))
    await user.click(confirm)
    await waitFor(() => expect(proposals.acceptMyProposal).toHaveBeenCalledWith(proposal.id))
    expect(await screen.findByText("You accepted Lens Studio's proposal. This is not a booking or payment — confirm details and payment directly with the supplier.")).toBeInTheDocument()
    expect(proposals.shareMyContact).not.toHaveBeenCalled()
  })

  it('shares the contact with one supplier without accepting', async () => {
    const user = userEvent.setup()
    eventRequestPage()
    vi.mocked(proposals.listMyProposals).mockResolvedValue([proposal, rival])
    vi.mocked(proposals.shareMyContact).mockResolvedValue({ supplier: 'flash-co', contact_shared_at: '2026-12-23T09:00:00+08:00' })
    renderRoute('/account/event-requests')
    const group = await screen.findByRole('region', { name: 'Photography proposals' })
    await user.click(within(group).getAllByRole('button', { name: 'Share my contact' })[1])
    const dialog = await screen.findByRole('dialog', { name: 'Share your contact with Flash Co?' })
    expect(within(dialog).getByText(/You are not accepting a proposal/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(within(dialog).getByRole('button', { name: 'Share my contact' }))
    await waitFor(() => expect(proposals.shareMyContact).toHaveBeenCalledWith(requestId, 'flash-co'))
    expect(await screen.findByText('Flash Co can now see your contact details.')).toBeInTheDocument()
    expect(proposals.acceptMyProposal).not.toHaveBeenCalled()
  })

  it('says only the name and email are shared when the account has no mobile number', async () => {
    const user = userEvent.setup()
    eventRequestPage()
    vi.mocked(proposals.listMyProposals).mockResolvedValue([proposal])
    const { unmount } = renderRoute('/account/event-requests')
    await user.click(await screen.findByRole('button', { name: 'Share my contact' }))
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/will see your name and email address so they can contact you/)).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Add a mobile number' })).toHaveAttribute('href', '/account')
    unmount()

    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [], mobile_number: '09171234567' }))
    renderRoute('/account/event-requests')
    await user.click(await screen.findByRole('button', { name: 'Share my contact' }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/will see your name, email address and mobile number/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('link', { name: 'Add a mobile number' })).not.toBeInTheDocument()
  })

  it('says the supplier sees a mobile number only when the account has one', async () => {
    vi.mocked(proposals.getMyProposal).mockResolvedValue({ ...proposal, contact_shared_at: '2026-12-23T09:00:00+08:00' })
    const { unmount } = renderRoute(`/account/proposals/${proposal.id}`)
    expect(await screen.findByText(/Lens Studio can see your name and email address\./)).toBeInTheDocument()
    unmount()

    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [], mobile_number: '09171234567' }))
    const second = renderRoute(`/account/proposals/${proposal.id}`)
    expect(await screen.findByText(/Lens Studio can see your name, email address and mobile number\./)).toBeInTheDocument()
    second.unmount()

    // Not known yet: never claim that less is visible than may be.
    vi.mocked(authApi.fetchMe).mockReturnValue(new Promise(() => {}))
    renderRoute(`/account/proposals/${proposal.id}`)
    expect(await screen.findByText(/Lens Studio can see your name, email address and mobile number\./)).toBeInTheDocument()
  })

  it('shows the proposal read-only and declines it through the dialog', async () => {
    const user = userEvent.setup()
    vi.mocked(proposals.getMyProposal).mockResolvedValue({ ...proposal, status: 'viewed' })
    vi.mocked(proposals.declineMyProposal).mockResolvedValue({ ...proposal, status: 'declined', can_decline: false, can_accept: false })
    renderRoute(`/account/proposals/${proposal.id}`)
    expect(await screen.findByText(/This does not reserve the date/)).toBeInTheDocument()
    expect(screen.getByText('Travel outside Kabankalan')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Cake table' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Birthday coverage' })).toBeInTheDocument()
    expect(screen.getByText('Viewed')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Proposal items' })).toHaveTextContent('Coverage')
    expect(screen.getByText(/Confirm prices and payment directly with the supplier/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /book/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Decline proposal' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/Reason/), 'Chose another studio')
    await user.click(within(dialog).getByRole('button', { name: 'Decline proposal' }))
    await waitFor(() => expect(proposals.declineMyProposal).toHaveBeenCalledWith(proposal.id, 'Chose another studio'))
    expect(await screen.findByText('You declined this proposal.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Decline proposal' })).not.toBeInTheDocument()
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import { listInquiryMessages } from '@/lib/inquiry-messages'
import * as supplierApi from '@/lib/supplier/api'
import { getPortfolio } from '@/lib/supplier/portfolio-api'
import { startQuotation } from '@/lib/supplier/quotations'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness({ status: 'published' })), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()), getLeads: vi.fn(), getLead: vi.fn(), declineLead: vi.fn(), getPackages: vi.fn(async () => []), saveProposal: vi.fn(), sendProposal: vi.fn(), withdrawProposal: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []) }
})

vi.mock('@/lib/supplier/quotations', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/quotations')>()), startQuotation: vi.fn() }))
vi.mock('@/lib/inquiry-messages', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/inquiry-messages')>()), listInquiryMessages: vi.fn() }))

const auth = vi.mocked(authApi)
const supplier = vi.mocked(supplierApi)
const businessId = '01jfake0000000000000000001'
const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1 }

const lead: supplierApi.SupplierLead = {
  id: '01jlead00000000000000000001',
  status: 'delivered',
  applied: false,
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
  responded_at: null,
  declined_at: null,
  decline_reason: null,
  shared_contact: null,
  proposal: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(createMe())
  supplier.getLeads.mockResolvedValue({ data: [lead], meta })
  supplier.getLead.mockResolvedValue({ ...lead, status: 'viewed' })
  supplier.declineLead.mockResolvedValue({ ...lead, status: 'declined', decline_reason: 'not_available' })
})

describe('supplier lead inbox', () => {
  it('opens the lead a notification links to', async () => {
    const other = { ...lead, id: '01jlead00000000000000000002', category: 'Catering' }
    supplier.getLeads.mockResolvedValue({ data: [lead, other], meta: { ...meta, total: 2 } })
    supplier.getLead.mockResolvedValue({ ...other, status: 'viewed' })
    renderRoute(`/supplier/test-supplier/leads?lead=${other.id}`)
    await waitFor(() => expect(supplier.getLead).toHaveBeenCalledWith(businessId, other.id))
    expect(await screen.findByRole('button', { name: /Catering · Birthday/ })).toHaveAttribute('aria-current', 'true')
  })

  it('moves to the details of the chosen lead, which sit below the list on a phone', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    const details = await screen.findByRole('region', { name: 'Lead details' })
    // jsdom has no layout: below the screen once it shows, nowhere while it is hidden.
    details.getBoundingClientRect = () => ({ top: details.classList.contains('hidden') ? 0 : 900 }) as DOMRect
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    expect(details).toHaveFocus()
  })

  it('opens the first lead beside the list on a wide screen, but never a new one, which would mark it viewed', async () => {
    const wide = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query.includes('min-width'), addEventListener: vi.fn(), removeEventListener: vi.fn() }) as never)
    supplier.getLeads.mockResolvedValue({ data: [{ ...lead, status: 'viewed' }], meta })
    const { unmount } = renderRoute('/supplier/test-supplier/leads')
    await waitFor(() => expect(supplier.getLead).toHaveBeenCalledWith(businessId, lead.id))
    unmount()

    supplier.getLead.mockClear()
    supplier.getLeads.mockResolvedValue({ data: [lead], meta })
    renderRoute('/supplier/test-supplier/leads')
    await screen.findByRole('button', { name: /Photography · Birthday/ })
    expect(supplier.getLead).not.toHaveBeenCalled()
    wide.mockRestore()
  })

  it('says that shared contact details are hidden while the business is suspended', async () => {
    supplier.getLead.mockResolvedValue({ ...lead, status: 'responded', contact_hidden: true })
    renderRoute(`/supplier/test-supplier/leads?lead=${lead.id}`)
    expect(await screen.findByText('Customer contact details are hidden while your business is suspended.')).toBeInTheDocument()
  })

  it('brings the details into view when they are below the list', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    const button = await screen.findByRole('button', { name: /Photography · Birthday/ })
    const detail = screen.getByRole('region', { name: 'Lead details' })
    detail.getBoundingClientRect = () => ({ top: 2000 }) as DOMRect
    await user.click(button)
    expect(detail).toHaveFocus()
  })

  it('tells an unverified business why no leads arrive', async () => {
    supplier.getLeads.mockResolvedValue({ data: [], meta: { ...meta, total: 0, needs_verification: true } })
    renderRoute('/supplier/test-supplier/leads')
    expect(await screen.findByRole('link', { name: 'Get verified' })).toHaveAttribute('href', '/supplier/test-supplier/verification')
  })

  it('tells an owner of several businesses that they share one lead per request', async () => {
    const [mine] = createMe().suppliers
    const note = /only one of them gets each event request/
    auth.fetchMe.mockResolvedValue(createMe({ suppliers: [mine, { ...mine, id: '01jfake0000000000000000002', slug: 'second', name: 'Second', role: 'editor' }] }))
    const { unmount } = renderRoute('/supplier/test-supplier/leads')
    await screen.findByRole('list', { name: 'Leads' })
    expect(screen.queryByText(note)).not.toBeInTheDocument()
    unmount()

    auth.fetchMe.mockResolvedValue(createMe({ suppliers: [mine, { ...mine, id: '01jfake0000000000000000002', slug: 'second', name: 'Second' }] }))
    renderRoute('/supplier/test-supplier/leads')
    expect(await screen.findByText(note)).toBeInTheDocument()
  })

  it('is a profile tab and lists leads with status badges and the privacy line', async () => {
    renderRoute('/supplier/test-supplier/leads')
    expect(await screen.findByRole('heading', { name: 'Leads' })).toBeInTheDocument()
    // The badge counts unopened leads (the same request as the dashboard's next steps).
    expect(screen.getByRole('link', { name: /^Leads/ })).toHaveAttribute('aria-current', 'page')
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

  it('keeps the only new lead open when opening it empties the "New" list', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: 'New' }))
    // Opening marks it viewed on the server, so the next "New" list is empty.
    supplier.getLead.mockImplementation(async () => {
      supplier.getLeads.mockResolvedValue({ data: [], meta: { ...meta, total: 0 } })
      return { ...lead, status: 'viewed' }
    })
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Photography · Birthday/ })).not.toBeInTheDocument())
    expect(within(screen.getByRole('region', { name: 'Lead details' })).getByText('Garden party in the afternoon')).toBeInTheDocument()
    // Another filter starts clean.
    await user.click(screen.getByRole('button', { name: 'Declined' }))
    expect(await screen.findByRole('heading', { name: 'No declined leads' })).toBeInTheDocument()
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

  it('writes a proposal: live total from qty × unit price, then saves and sends it (WP-3.3)', async () => {
    const user = userEvent.setup()
    const photo = { id: '01jphoto000000000000000001', caption: 'Garden wedding', alt_text: null, type: 'image' as const, video: null, album: null, visibility: 'visible' as const, moderation_status: 'approved', sort_order: 0, processing_status: 'ready' as const, size_bytes: 1, image: {}, created_at: null }
    vi.mocked(getPortfolio).mockResolvedValue([photo, { ...photo, id: '01jphoto000000000000000002', caption: 'Hidden one', visibility: 'hidden' }])
    const proposal: supplierApi.SupplierProposal = {
      id: '01jprop0000000000000000001', status: 'sent', title: 'Birthday coverage', summary: null, exclusions: null, availability: null, photos: [],
      items: [{ description: 'Coverage', quantity: '2.50', unit_price: '333.33', line_total: '833.33' }],
      total_amount: '833.33', currency: 'PHP', valid_until: '2027-01-31', terms_note: null,
      sent_at: '2026-12-23T08:00:00+08:00', viewed_at: null, accepted_at: null, declined_at: null, decline_reason: null, withdrawn_at: null, expired_at: null, updated_at: null,
    }
    supplier.saveProposal.mockResolvedValue({ ...lead, status: 'viewed', proposal: { ...proposal, status: 'draft', sent_at: null } })
    supplier.sendProposal.mockResolvedValue({ ...lead, status: 'responded', proposal })
    renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await user.click(await screen.findByRole('button', { name: 'Send a proposal' }))
    const form = screen.getByRole('form', { name: 'Proposal' })
    await user.type(within(form).getByLabelText('Title'), 'Birthday coverage')
    await user.type(within(form).getByLabelText('Description'), 'Coverage')
    await user.clear(within(form).getByLabelText('Qty'))
    await user.type(within(form).getByLabelText('Qty'), '2.5')
    await user.type(within(form).getByLabelText(/Unit price/), '333.33')
    // 2.5 × 333.33 = 833.325, rounded half-up like the server.
    expect(within(form).getByLabelText('Proposal total')).toHaveTextContent('₱833.33')
    await user.click(within(form).getByRole('button', { name: 'Add item' }))
    expect(within(form).getAllByLabelText('Description')).toHaveLength(2)
    await user.click(within(form).getByRole('button', { name: 'Remove item 2' }))
    await user.type(within(form).getByLabelText('Valid until'), '2027-01-31')
    await user.type(within(form).getByLabelText('Not included (optional)'), 'Travel')
    await user.selectOptions(within(form).getByLabelText('Are you free on this date? (optional)'), 'needs_confirmation')
    await user.click(await within(form).findByRole('button', { name: 'Garden wedding' }))
    await user.click(within(form).getByRole('button', { name: 'Send proposal' }))
    await waitFor(() => expect(supplier.sendProposal).toHaveBeenCalledWith(businessId, lead.id))
    expect(supplier.saveProposal).toHaveBeenCalledWith(businessId, lead.id, {
      title: 'Birthday coverage', summary: null, exclusions: 'Travel', availability: 'needs_confirmation', photos: ['01jphoto000000000000000001'], valid_until: '2027-01-31', terms_note: null,
      items: [{ description: 'Coverage', quantity: '2.5', unit_price: '333.33' }],
    })
    expect(within(form).queryByRole('button', { name: 'Hidden one' })).not.toBeInTheDocument()
    const sent = await screen.findByRole('region', { name: 'Your proposal' })
    expect(within(sent).getByText(/Proposal sent · Valid until 31 Jan 2027/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/\bbook/i)
    // WP-4.8: a quotation starts from the offer that was sent.
    vi.mocked(startQuotation).mockResolvedValue({ can_use: true, input: { customer_name: null, event_name: 'Birthday', event_date: null, valid_until: null, inclusions: null, note: null, lines: [{ description: 'Coverage', quantity: '2.50', unit_price: '333.33' }] } })
    await user.click(within(sent).getByRole('button', { name: 'Make a quotation' }))
    expect(await screen.findByLabelText('Quotation total')).toHaveTextContent('₱833.33')
    expect(startQuotation).toHaveBeenCalledWith(businessId, { proposal: proposal.id })
    await user.keyboard('{Escape}')
    await user.click(within(sent).getByRole('button', { name: 'Withdraw proposal' }))
    expect(supplier.withdrawProposal).not.toHaveBeenCalled()
    await user.click(within(await screen.findByRole('dialog', { name: 'Withdraw this proposal?' })).getByRole('button', { name: 'Withdraw' }))
    expect(supplier.withdrawProposal).toHaveBeenCalledWith(businessId, lead.id)
  })

  it('asks before typed proposal text is lost, and says when the draft is saved', async () => {
    const user = userEvent.setup()
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const other = { ...lead, id: '01jlead00000000000000000002', category: 'Catering' }
    supplier.getLeads.mockResolvedValue({ data: [lead, other], meta: { ...meta, total: 2 } })
    const view = renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await user.click(await screen.findByRole('button', { name: 'Send a proposal' }))
    // Nothing typed yet: Close does not ask.
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(ask).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Send a proposal' }))
    const form = screen.getByRole('form', { name: 'Proposal' })
    await user.type(within(form).getByLabelText('Title'), 'Coverage')
    await user.type(within(form).getByLabelText('Description'), 'Photos')
    await user.type(within(form).getByLabelText(/Unit price/), '1000')
    await user.type(within(form).getByLabelText('Valid until'), '2027-01-31')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: /Catering · Birthday/ }))
    await user.click(screen.getByRole('button', { name: 'Declined' }))
    await user.click(screen.getByRole('link', { name: 'Plan' }))
    expect(ask).toHaveBeenCalledTimes(4)
    expect(view.router.state.location.pathname).toBe('/supplier/test-supplier/leads')
    expect(within(form).getByLabelText('Title')).toHaveValue('Coverage')

    supplier.saveProposal.mockResolvedValue({ ...lead, status: 'viewed', proposal: {
      id: '01jprop0000000000000000001', status: 'draft', title: 'Coverage', summary: null, exclusions: null, availability: null, photos: [], items: [{ description: 'Photos', quantity: '1.00', unit_price: '1000.00', line_total: '1000.00' }],
      total_amount: '1000.00', currency: 'PHP', valid_until: '2027-01-31', terms_note: null, sent_at: null, viewed_at: null, accepted_at: null, declined_at: null, decline_reason: null, withdrawn_at: null, expired_at: null, updated_at: null,
    } })
    await user.click(within(form).getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText('Draft saved')).toHaveAttribute('role', 'status')
    await user.click(screen.getByRole('button', { name: /Catering · Birthday/ }))
    expect(ask).toHaveBeenCalledTimes(4)
    expect(screen.queryByRole('form', { name: 'Proposal' })).not.toBeInTheDocument()
    ask.mockRestore()
  })

  it('asks also while a save is under way, and before another business opens', async () => {
    const user = userEvent.setup()
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ suppliers: [createMe().suppliers[0], { ...createMe().suppliers[0], id: '01jfake0000000000000000002', slug: 'second-biz', name: 'Second Biz' }] }))
    const other = { ...lead, id: '01jlead00000000000000000002', category: 'Catering' }
    supplier.getLeads.mockResolvedValue({ data: [lead, other], meta: { ...meta, total: 2 } })
    const view = renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await user.click(await screen.findByRole('button', { name: 'Send a proposal' }))
    const form = screen.getByRole('form', { name: 'Proposal' })
    await user.type(within(form).getByLabelText('Title'), 'Coverage')

    await user.selectOptions(await screen.findByLabelText('Business'), 'Second Biz')
    expect(ask).toHaveBeenCalledTimes(1)
    expect(view.router.state.location.pathname).toBe('/supplier/test-supplier/leads')
    expect(within(form).getByLabelText('Title')).toHaveValue('Coverage')

    await user.type(within(form).getByLabelText('Description'), 'Photos')
    await user.type(within(form).getByLabelText(/Unit price/), '1000')
    await user.type(within(form).getByLabelText('Valid until'), '2027-01-31')
    supplier.saveProposal.mockReturnValue(new Promise(() => {}))
    await user.click(within(form).getByRole('button', { name: 'Save draft' }))
    await user.click(screen.getByRole('button', { name: /Catering · Birthday/ }))
    expect(ask).toHaveBeenCalledTimes(2)
    ask.mockRestore()
  })

  it('cleans a typed quantity like a price and stops one with words', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await user.click(await screen.findByRole('button', { name: 'Send a proposal' }))
    const quantity = screen.getByLabelText<HTMLInputElement>('Qty')
    await user.clear(quantity)
    await user.type(quantity, '1,000')
    expect(quantity).toHaveValue('1000')
    expect(quantity).toBeValid()
    await user.type(quantity, ' pax')
    expect(quantity).toBeInvalid()
  })

  it('says why a lead from a notification cannot open, and keeps an open lead when a refresh fails', async () => {
    const user = userEvent.setup()
    const failure = new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' })
    supplier.getLeads.mockResolvedValue({ data: [], meta: { ...meta, total: 0 } })
    supplier.getLead.mockRejectedValueOnce(failure)
    renderRoute(`/supplier/test-supplier/leads?lead=${lead.id}`)
    const detail = await screen.findByRole('region', { name: 'Lead details' })
    expect(await within(detail).findByText('Server error.')).toBeInTheDocument()
    await user.click(within(detail).getByRole('button', { name: 'Try again' }))
    expect(await within(detail).findByText('Garden party in the afternoon')).toBeInTheDocument()

    supplier.getLeads.mockRejectedValue(failure)
    const calls = supplier.getLeads.mock.calls.length
    window.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(supplier.getLeads.mock.calls.length).toBeGreaterThan(calls))
    expect(screen.getByRole('region', { name: 'Lead details' })).toHaveTextContent('Garden party in the afternoon')
  })

  it('shows the customer contact card only once the customer shared it (WP-3.4)', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    await screen.findByRole('heading', { name: /Photography for a Birthday/ })
    expect(screen.queryByRole('region', { name: 'Contact details' })).not.toBeInTheDocument()
    expect(screen.getAllByText(/Customer contact details are shared only if the customer chooses you/).length).toBeGreaterThan(0)
  })

  it('shows name, email and mobile with the not-a-booking line after an accept, and warns before withdrawing', async () => {
    const user = userEvent.setup()
    const accepted: supplierApi.SupplierProposal = {
      id: '01jprop0000000000000000001', status: 'accepted', title: 'Birthday coverage', summary: null, exclusions: null, availability: null, photos: [],
      items: [{ description: 'Coverage', quantity: '1.00', unit_price: '1000.00', line_total: '1000.00' }],
      total_amount: '1000.00', currency: 'PHP', valid_until: '2027-01-31', terms_note: null,
      sent_at: '2026-12-23T08:00:00+08:00', viewed_at: '2026-12-23T08:10:00+08:00', accepted_at: '2026-12-23T09:00:00+08:00',
      declined_at: null, decline_reason: null, withdrawn_at: null, expired_at: null, updated_at: null,
    }
    supplier.getLead.mockResolvedValue({
      ...lead, status: 'responded', proposal: accepted,
      shared_contact: { name: 'Bea Santos', email: 'bea@example.test', mobile: '09171234567', shared_at: '2026-12-23T09:00:00+08:00', shared_via: 'proposal_accepted' },
    })
    renderRoute('/supplier/test-supplier/leads')
    await user.click(await screen.findByRole('button', { name: /Photography · Birthday/ }))
    const card = await screen.findByRole('region', { name: 'Contact details' })
    expect(within(card).getByText('Bea Santos')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'bea@example.test' })).toHaveAttribute('href', 'mailto:bea@example.test')
    expect(within(card).getByRole('link', { name: '09171234567' })).toHaveAttribute('href', 'tel:09171234567')
    expect(within(card).getByText(/The customer accepted your proposal and shared these details/)).toBeInTheDocument()
    expect(within(card).getByText(/This is not a booking or payment/)).toBeInTheDocument()
    const mine = screen.getByRole('region', { name: 'Your proposal' })
    expect(within(mine).getByText(/Proposal accepted/)).toBeInTheDocument()
    await userEvent.click(within(mine).getByRole('button', { name: 'Withdraw proposal' }))
    expect(await screen.findByRole('dialog', { name: 'Withdraw from this event?' })).toHaveTextContent('We tell them at once')
    expect(supplier.withdrawProposal).not.toHaveBeenCalled()
  })
})

describe('messages about an offer (WP-8.3)', () => {
  it('marks a lead with a new message and opens the thread without the customer’s name', async () => {
    const asked = { ...lead, status: 'responded' as const, thread: { total: 1, unread: 1, can_send: true } }
    supplier.getLeads.mockResolvedValue({ data: [asked], meta })
    supplier.getLead.mockResolvedValue(asked)
    vi.mocked(listInquiryMessages).mockResolvedValue({ data: [{ id: 'm1', from: 'customer', body: 'Is the album included?', removed: false, created_at: null }], meta: { ...meta, can_send: true } })
    renderRoute('/supplier/test-supplier/leads')
    await userEvent.setup().click(await screen.findByRole('button', { name: /1 new message/ }))
    const region = await screen.findByRole('region', { name: 'Messages with Customer' })
    expect(within(region).getByText('Is the album included?')).toBeInTheDocument()
    expect(listInquiryMessages).toHaveBeenCalledWith({ side: 'supplier', business: businessId, lead: lead.id }, 1)

    // A message being written is not lost without asking.
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.type(within(region).getByLabelText('Write a message'), 'Yes, it is')
    await userEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(ask).toHaveBeenCalledTimes(1)
    expect(within(region).getByLabelText('Write a message')).toHaveValue('Yes, it is')
    ask.mockRestore()
  })
})

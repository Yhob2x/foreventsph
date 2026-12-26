import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import * as plans from '@/lib/event-plans'
import { listMyEventRequests, type MyEventRequest } from '@/lib/public/event-requests'
import { listMyProposals, type MyProposal } from '@/lib/public/proposals'
import { createPlan, createPlanSupplier, createTask, createViewerPlan, PLAN_ID } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/event-plans')>()),
  listPlanGuests: vi.fn(), addPlanGuest: vi.fn(), updatePlanGuest: vi.fn(), importPlanGuests: vi.fn(),
  addPlanSupplier: vi.fn(), updatePlanSupplier: vi.fn(), addPlanDocument: vi.fn(), downloadPlanDocument: vi.fn(),
  getPlan: vi.fn(), addPlanItem: vi.fn(), updatePlanItem: vi.fn(), reorderPlanItems: vi.fn(), getPlanRecommendations: vi.fn(async () => ({ data: [], open_categories: [] })),
}))
vi.mock('@/lib/public/event-requests', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/event-requests')>()), listMyEventRequests: vi.fn() }))
vi.mock('@/lib/public/proposals', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/proposals')>()), listMyProposals: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []) }))

const base = `/account/plans/${PLAN_ID}`

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  vi.mocked(plans.getPlan).mockResolvedValue(createPlan())
  for (const change of [plans.addPlanItem, plans.updatePlanItem, plans.reorderPlanItems]) vi.mocked(change).mockResolvedValue(createPlan())
})

describe('Checklist', () => {
  it('notes a task without asking for a group', async () => {
    renderRoute(`${base}/checklist`)
    await userEvent.click(await screen.findByRole('button', { name: 'Add task' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a task' })
    await userEvent.type(within(dialog).getByLabelText('Task'), 'Rent a van')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add task' }))
    await waitFor(() => expect(plans.addPlanItem).toHaveBeenCalledWith(PLAN_ID, 'tasks', expect.objectContaining({ title: 'Rent a van', category: 'Other' })))
  })
})

describe('Event day', () => {
  it('shows times and places, and moves only entries at the same time', async () => {
    renderRoute(`${base}/event-day`)
    expect(await screen.findByText('Ana Reyes')).toBeInTheDocument()
    expect(screen.getByText('Chapel')).toBeInTheDocument()
    expect(screen.getByText(/2:00 PM/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Move "Ceremony" down' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Move "Cocktails" up' }))
    expect(plans.reorderPlanItems).toHaveBeenCalledWith(PLAN_ID, 'run-sheet', ['r1', 'r3', 'r2'])
    await userEvent.selectOptions(screen.getByLabelText('Status of Ceremony'), 'in_progress')
    await waitFor(() => expect(plans.updatePlanItem).toHaveBeenCalledWith(PLAN_ID, 'run-sheet', 'r1', { status: 'in_progress' }))
  })
  it('gives viewers the program without controls', async () => {
    vi.mocked(plans.getPlan).mockResolvedValue(createViewerPlan())
    renderRoute(`${base}/event-day`)
    expect(await screen.findByText('Ceremony')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add entry|Edit/ })).not.toBeInTheDocument()
  })
})

describe('Guests', () => {
  const guest: plans.PlanGuest = { id: 'g1', name: 'Santos family', group_name: 'Bride', seats: 4, reply: 'invited', dietary: 'No pork', table_name: '1', notes: null, attended_at: null }
  const totals = { ...createPlan().guests, attending: 77 }
  beforeEach(() => {
    vi.mocked(plans.addPlanGuest).mockResolvedValue(totals)
    vi.mocked(plans.updatePlanGuest).mockImplementation(async (_, __, input) => ({ data: { ...guest, ...(input.attended ? { attended_at: '2027-01-01T10:00:00+08:00' } : { reply: input.reply ?? guest.reply }) }, totals }))
    vi.mocked(plans.listPlanGuests).mockResolvedValue({ data: [guest], meta: { current_page: 1, last_page: 1, per_page: 50, total: 1, max: 1500 }, groups: ['Bride'] })
  })
  it('finds guests, notes a reply and shows the new totals', async () => {
    renderRoute(`${base}/guests`)
    expect((await screen.findByText('Table: 1')).closest('li')).toHaveTextContent(/Bride.*Table: 1.*No pork/)
    await userEvent.selectOptions(screen.getByLabelText('Reply of Santos family'), 'attending')
    await waitFor(() => expect(plans.updatePlanGuest).toHaveBeenCalledWith(PLAN_ID, 'g1', { reply: 'attending' }))
    expect(await screen.findByText('Santos family: coming.')).toBeInTheDocument()
    expect(screen.getByText('77')).toBeInTheDocument()
    // At the door: one request for each arrival.
    const reads = vi.mocked(plans.listPlanGuests).mock.calls.length
    await userEvent.click(screen.getByRole('checkbox', { name: 'Arrived Santos family' }))
    expect(await screen.findByText('Santos family arrived.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Arrived Santos family' })).toBeChecked()
    expect(plans.listPlanGuests).toHaveBeenCalledTimes(reads)
    expect(plans.getPlan).toHaveBeenCalledTimes(1)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Name, group or table' }), 'santos')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(plans.listPlanGuests).toHaveBeenLastCalledWith(PLAN_ID, { q: 'santos', reply: '', group: '', page: 1 }))
  })
  it('adds a guest', async () => {
    renderRoute(`${base}/guests`)
    await userEvent.click(await screen.findByRole('button', { name: 'Add guest' }))
    const dialog = screen.getByRole('dialog', { name: 'Add a guest' })
    await userEvent.type(within(dialog).getByLabelText('Name of the guest or family'), 'Ben Cruz')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add guest' }))
    await waitFor(() => expect(plans.addPlanGuest).toHaveBeenCalledWith(PLAN_ID, { name: 'Ben Cruz', seats: '1', reply: 'not_invited' }))
  })
  it('lists the wrong rows of a file, then says how many were added', async () => {
    vi.mocked(plans.importPlanGuests)
      .mockRejectedValueOnce(new ApiError({ message: 'Invalid', status: 422, code: 'VALIDATION_ERROR', details: { file: ['Row 3: Write the name of the guest or family.'] } }))
      .mockResolvedValueOnce({ data: { added: 2, skipped: 1 }, totals })
    renderRoute(`${base}/guests`)
    await userEvent.click(await screen.findByRole('button', { name: 'Import' }))
    const dialog = screen.getByRole('dialog', { name: 'Import a guest list' })
    await userEvent.upload(within(dialog).getByLabelText('CSV file'), new File(['Name'], 'guests.csv', { type: 'text/csv' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Import' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Row 3: Write the name of the guest or family.')
    // A changed file has to be chosen again: the browser cannot read the old one any more.
    expect(within(dialog).getByRole('button', { name: 'Import' })).toBeDisabled()
    await userEvent.upload(within(dialog).getByLabelText('CSV file'), new File(['Name\nAna'], 'guests.csv', { type: 'text/csv' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Import' }))
    expect(await screen.findByText('2 guests added, 1 already on your list.')).toBeInTheDocument()
  })
  it('shows viewers the totals only', async () => {
    vi.mocked(plans.getPlan).mockResolvedValue(createViewerPlan())
    renderRoute(`${base}/guests`)
    expect(await screen.findByText(/The names are only for people who can edit/)).toBeInTheDocument()
    expect(screen.queryByText('Santos family')).not.toBeInTheDocument()
    expect(plans.listPlanGuests).not.toHaveBeenCalled()
  })
})

describe('Documents', () => {
  it('uploads a file with its kind and shows what it belongs to', async () => {
    renderRoute(`${base}/documents`)
    expect(await screen.findByText(/234 KB · Bea Santos.*Budget: Catering/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    const dialog = screen.getByRole('dialog', { name: 'Upload a document' })
    const file = new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' })
    await userEvent.upload(within(dialog).getByLabelText('File'), file)
    await userEvent.selectOptions(within(dialog).getByLabelText('Kind'), 'receipt')
    // jsdom calls a required file input empty after an upload, so its own check would stop a click.
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Upload' }).closest('form')!)
    await waitFor(() => expect(plans.addPlanDocument).toHaveBeenCalledWith(PLAN_ID, file, { category: 'receipt' }))
  })
  it('downloads on request, and offers deleting only where it is allowed', async () => {
    vi.mocked(plans.downloadPlanDocument).mockRejectedValue(new ApiError({ message: 'Not found', status: 404, code: 'NOT_FOUND' }))
    renderRoute(`${base}/documents`)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Venue contract.pdf' }))
    expect(screen.getByText(/Only Ana Reyes or someone who manages/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete document' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Download Catering quotation.pdf' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
  it('is not there for viewers', async () => {
    vi.mocked(plans.getPlan).mockResolvedValue(createViewerPlan())
    renderRoute(`${base}/documents`)
    expect(await screen.findByText(/Only people who can edit this plan can open this page/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Documents' })).not.toBeInTheDocument()
  })
})

describe('Proposals', () => {
  const request: MyEventRequest = {
    id: '01jrequest0000000000000001', status: 'open', can_cancel: true, event_type: { slug: 'wedding', name: 'Wedding' }, event_date: '2099-01-01', location: null, guest_count: 100, budget_total: null,
    categories: [{ slug: 'photography', name: 'Photography' }], notes: null, suppliers_found: 1, suppliers_declined: 0, applications: 0, open_to_applications: false, unmatched_categories: [], declined_categories: [], created_at: '2026-12-23T08:00:00+08:00',
  }
  const proposal: MyProposal = {
    id: '01jprop0000000000000000001', event_request_id: request.id, status: 'sent', can_decline: true, can_accept: true, contact_shared_at: null, can_share_contact: true,
    category: { slug: 'photography', name: 'Photography' }, supplier: { name: 'Flash Co', slug: 'flash-co', listed: true, logo_url: null, verified: true }, applied: false, title: 'Coverage', summary: null, exclusions: null,
    availability: null, photos: [], items: [], total_amount: '15000.00', currency: 'PHP', valid_until: '2027-01-31', terms_note: null, sent_at: null, viewed_at: null, accepted_at: null, declined_at: null, decline_reason: null,
  }
  beforeEach(() => {
    vi.mocked(listMyEventRequests).mockResolvedValue({ data: [request], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    vi.mocked(listMyProposals).mockResolvedValue([proposal])
  })
  it('compares the proposals of this plan and saves a supplier as quoted', async () => {
    const saved = createPlan({ suppliers: [{ ...createPlanSupplier(), id: 's9', status: 'shortlisted', supplier: { ...createPlanSupplier().supplier!, slug: 'flash-co', name: 'Flash Co' } }] })
    vi.mocked(plans.addPlanSupplier).mockResolvedValue(saved)
    vi.mocked(plans.updatePlanSupplier).mockResolvedValue({ ...saved, suppliers: [{ ...saved.suppliers[0], status: 'quoted' }] })
    renderRoute(`${base}/proposals`)
    await userEvent.click(await screen.findByRole('button', { name: 'Save to plan Flash Co' }))
    await waitFor(() => expect(plans.updatePlanSupplier).toHaveBeenCalledWith(PLAN_ID, 's9', { status: 'quoted' }))
    expect(plans.addPlanSupplier).toHaveBeenCalledWith(PLAN_ID, { supplier: 'flash-co', category: 'photography' })
    expect(await screen.findByText('In your plan')).toBeInTheDocument()
    expect(listMyEventRequests).toHaveBeenCalledWith(1, PLAN_ID)
    expect(screen.getByRole('link', { name: 'Ask for offers' })).toHaveAttribute('href', `/account/event-requests/new?plan=${PLAN_ID}`)
    expect(screen.getByText(/A request keeps the date you sent it with/)).toBeInTheDocument()
  })

  it('an accepted proposal becomes the selected supplier with its price in the budget', async () => {
    vi.mocked(listMyProposals).mockResolvedValue([{ ...proposal, status: 'accepted' }])
    const row = { ...createPlanSupplier(), id: 's9', supplier: { ...createPlanSupplier().supplier!, slug: 'flash-co', name: 'Flash Co' } }
    const empty = createPlan({ suppliers: [{ ...row, status: 'quoted' }] })
    const line = { id: 'b9', name: 'Photos', supplier_category: { slug: 'photography', name: 'Photography' }, planned_amount: '12000.00', quoted_amount: null }
    const plan = { ...empty, budget: { ...empty.budget, items: [line] } }
    vi.mocked(plans.getPlan).mockResolvedValue(plan)
    const chosen = { ...plan, suppliers: [{ ...row, status: 'selected' as const }] }
    vi.mocked(plans.updatePlanSupplier).mockResolvedValue(chosen)
    vi.mocked(plans.updatePlanItem).mockResolvedValue(chosen)
    renderRoute(`${base}/proposals`)
    await userEvent.click(await screen.findByRole('button', { name: 'Save to plan Flash Co' }))
    await waitFor(() => expect(plans.updatePlanItem).toHaveBeenCalledWith(PLAN_ID, 'budget-items', 'b9', { quoted_amount: '15000.00' }))
    expect(plans.updatePlanSupplier).toHaveBeenCalledWith(PLAN_ID, 's9', { status: 'selected' })
    expect(plans.addPlanItem).not.toHaveBeenCalled()
    expect(await screen.findByText('In your plan')).toBeInTheDocument()
    expect(screen.getByText('Flash Co is selected in your plan, with the price in your budget.')).toBeInTheDocument()
  })

  it.each([
    ['keeps a price that was already in the budget, and says so', '9000.00'],
    ['does not select the supplier when the price could not be saved', null],
  ])('an accepted proposal %s', async (_name, quoted) => {
    vi.mocked(listMyProposals).mockResolvedValue([{ ...proposal, status: 'accepted' }])
    const row = { ...createPlanSupplier(), id: 's9', supplier: { ...createPlanSupplier().supplier!, slug: 'flash-co', name: 'Flash Co' } }
    const empty = createPlan({ suppliers: [{ ...row, status: 'quoted' }] })
    const plan = { ...empty, budget: { ...empty.budget, items: [{ id: 'b9', name: 'Photos', supplier_category: { slug: 'photography', name: 'Photography' }, planned_amount: '12000.00', quoted_amount: quoted }] } }
    vi.mocked(plans.getPlan).mockResolvedValue(plan)
    vi.mocked(plans.updatePlanSupplier).mockResolvedValue({ ...plan, suppliers: [{ ...row, status: 'selected' }] })
    vi.mocked(plans.updatePlanItem).mockRejectedValue(new ApiError({ message: 'The server did not answer.', status: 500, code: 'server_error' }))
    renderRoute(`${base}/proposals`)
    await userEvent.click(await screen.findByRole('button', { name: 'Save to plan Flash Co' }))
    if (quoted) {
      expect(await screen.findByText('Flash Co is selected in your plan. Your budget keeps the price that was already there.')).toBeInTheDocument()
      expect(plans.updatePlanItem).not.toHaveBeenCalled()
    } else {
      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(plans.updatePlanSupplier).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Save to plan Flash Co' })).toBeEnabled()
    }
  })
})

describe('Payments', () => {
  it('records a payment and says that nobody checks it', async () => {
    renderRoute(`${base}/budget`)
    const section = await screen.findByRole('region', { name: 'Payments you recorded' })
    expect(section).toHaveTextContent('foreventsPh does not handle or check payments')
    expect(section).toHaveTextContent('Catering deposit₱20,000')
    expect(screen.getByText('Costs ₱5,000 more than planned')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Record payment' }))
    const dialog = screen.getByRole('dialog', { name: 'Record a payment' })
    await userEvent.type(within(dialog).getByLabelText('What did you pay for?'), 'Cake')
    await userEvent.type(within(dialog).getByLabelText('Amount (PHP)'), '1,500')
    await userEvent.selectOptions(within(dialog).getByLabelText('Budget item'), 'b1')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    await waitFor(() => expect(plans.addPlanItem).toHaveBeenCalledWith(PLAN_ID, 'payments', expect.objectContaining({ description: 'Cake', amount: '1500', budget_item: 'b1' })))
  })
  it('is not there for viewers', async () => {
    vi.mocked(plans.getPlan).mockResolvedValue(createViewerPlan())
    renderRoute(`${base}/budget`)
    expect(await screen.findByText('Catering')).toBeInTheDocument()
    expect(screen.queryByText(/Payments you recorded|Still to pay|Quoted/)).not.toBeInTheDocument()
  })
})

it('filters the checklist by high priority', async () => {
  vi.mocked(plans.getPlan).mockResolvedValue(createPlan({ tasks: [createTask('t1', 'Book the venue', { priority: 'high' }), createTask('t2', 'Order the cake')] }))
  renderRoute(`${base}/checklist`)
  await userEvent.click(await screen.findByRole('button', { name: 'High priority (1)' }))
  expect(screen.getByText('Book the venue')).toBeInTheDocument()
  expect(screen.queryByText('Order the cake')).not.toBeInTheDocument()
})

describe('People who can manage', () => {
  it('lets an administrator look after editors, not other administrators', async () => {
    const plan = createPlan()
    vi.mocked(plans.getPlan).mockResolvedValue(createPlan({ role: 'administrator', people: [
      ...plan.people.filter((person) => person.role === 'owner'),
      { ...plan.people[0], id: 'm1', name: 'Mia Cruz', role: 'administrator', pending: false },
      { ...plan.people[0], id: 'm2', name: 'Ed Lim', role: 'editor', pending: false },
    ] }))
    renderRoute(`${base}/people`)
    const role = await screen.findByLabelText('What Ed Lim may do')
    expect(within(role).queryByRole('option', { name: 'Can manage' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('What Mia Cruz may do')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove Mia Cruz' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove Ed Lim' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Make link' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leave this plan' })).toBeInTheDocument()
  })
})

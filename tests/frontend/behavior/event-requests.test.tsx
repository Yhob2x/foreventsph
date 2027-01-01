import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import * as adminApi from '@/lib/admin/event-requests-api'
import * as eventRequests from '@/lib/public/event-requests'
import type { MyEventRequest } from '@/lib/public/event-requests'
import { getPlan, getPlanRecommendations } from '@/lib/event-plans'
import { listEventTypes, listLocations } from '@/lib/taxonomy/public'
import { createPlan, PLAN_ID } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/system/health', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/system/health')>()), fetchHealth: vi.fn(() => new Promise(() => {})) }))
vi.mock('@/lib/public/event-requests', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/public/event-requests')>()),
  listMyEventRequests: vi.fn(async () => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })), createEventRequest: vi.fn(), cancelEventRequest: vi.fn(), closeApplications: vi.fn(),
}))
vi.mock('@/lib/event-plans', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/event-plans')>()), getPlan: vi.fn(), getPlanRecommendations: vi.fn(async () => ({ data: [], open_categories: [] })) }))
vi.mock('@/lib/admin/event-requests-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/event-requests-api')>()),
  listAdminEventRequests: vi.fn(), getAdminEventRequest: vi.fn(), decideEventRequest: vi.fn(),
  rematchEventRequest: vi.fn(), getMatchingSettings: vi.fn(), updateMatchingSettings: vi.fn(),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => [
    { slug: 'catering', name: 'Catering', description: null, icon_key: null, published_supplier_count: 0 },
    { slug: 'photography', name: 'Photography', description: null, icon_key: null, published_supplier_count: 0 },
  ]),
  listEventTypes: vi.fn(async () => [{ slug: 'birthday', name: 'Birthday' }]),
  listLocations: vi.fn(async () => [
    { slug: 'negros-occidental', name: 'Negros Occidental', type: 'province', psgc_code: null },
    { slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', psgc_code: null },
  ]),
}))

const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1 }
const row = (overrides: Partial<MyEventRequest> = {}): MyEventRequest => ({
  id: '01jrequest0000000000000001',
  status: 'submitted',
  can_cancel: true,
  event_type: { slug: 'birthday', name: 'Birthday' },
  event_date: '2027-02-14',
  location: { slug: 'kabankalan-city', name: 'City of Kabankalan' },
  guest_count: 100,
  budget_total: '30000.00',
  categories: [{ slug: 'catering', name: 'Catering' }, { slug: 'photography', name: 'Photography' }],
  notes: null,
  suppliers_found: 0,
  suppliers_declined: 0,
  applications: 0,
  open_to_applications: false,
  unmatched_categories: [],
  declined_categories: [],
  created_at: '2026-12-23T08:00:00+08:00',
  ...overrides,
})

describe('Ask for offers form', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  })

  it('sends the chosen services and shows the honest success copy', async () => {
    vi.mocked(eventRequests.createEventRequest).mockResolvedValue(row())
    renderRoute('/account/event-requests/new')
    expect(await screen.findByRole('heading', { level: 1, name: 'Ask for offers' })).toBeInTheDocument()
    expect(await screen.findByText('I agree that foreventsPh will share my event details with matching suppliers.')).toBeInTheDocument()
    // Only towns and cities are offered, not provinces.
    expect(screen.queryByRole('option', { name: 'Negros Occidental' })).toBeNull()

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Catering' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Photography' }))
    await userEvent.selectOptions(screen.getByLabelText(/Event type/), 'birthday')
    await userEvent.type(screen.getByLabelText(/Event date/), '2027-02-14')
    await userEvent.type(screen.getByLabelText('Start time (optional)'), '14:30')
    await userEvent.selectOptions(screen.getByLabelText(/Town or city/), 'kabankalan-city')
    await userEvent.type(screen.getByLabelText(/Guests/), '100')
    await userEvent.type(screen.getByLabelText(/Total budget/), '250,000')
    await userEvent.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))

    await waitFor(() => expect(eventRequests.createEventRequest).toHaveBeenCalled())
    expect(vi.mocked(eventRequests.createEventRequest).mock.calls[0][0]).toEqual({
      categories: ['catering', 'photography'], event_type: 'birthday', event_date: '2027-02-14', event_time: '14:30',
      location: 'kabankalan-city', guest_count: 100, budget_total: 250000, consent: true,
    })
    expect(await screen.findByRole('heading', { name: 'Request received' })).toBeInTheDocument()
    expect(screen.getByText("We're sharing your event details with matching suppliers. They don't see your name, phone or email.")).toBeInTheDocument()
    expect(screen.queryByText(/notified|sent to suppliers|booked/i)).toBeNull()
    expect(screen.getByText(/We also email you when a new one arrives/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View your requests' })).toHaveAttribute('href', '/account/event-requests')
  })

  it('cannot be filled in or sent before every list has loaded', async () => {
    let answer = (_: { slug: string; name: string }[]) => {}
    vi.mocked(listEventTypes).mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    renderRoute('/account/event-requests/new')
    expect(await screen.findByRole('checkbox', { name: 'Catering' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled()
    expect(screen.getByLabelText(/Guests/)).toBeDisabled()

    answer([{ slug: 'birthday', name: 'Birthday' }])
    expect(await screen.findByRole('button', { name: 'Send request' })).toBeEnabled()
    expect(screen.getByRole('checkbox', { name: 'Catering' })).toBeEnabled()
    expect(eventRequests.createEventRequest).not.toHaveBeenCalled()
  })

  it('says so when lists fail, and one Try again loads them all', async () => {
    const down = new ApiError({ status: 500, code: 'SERVER_ERROR', message: 'Something went wrong on our side.' })
    vi.mocked(listEventTypes).mockRejectedValueOnce(down)
    vi.mocked(listLocations).mockRejectedValueOnce(down)
    renderRoute('/account/event-requests/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Send request' })).toBeEnabled()
    expect(screen.getByRole('option', { name: 'Birthday' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'City of Kabankalan' })).toBeInTheDocument()
  })

  it('lets other suppliers apply only when the customer ticks it', async () => {
    vi.mocked(eventRequests.createEventRequest).mockResolvedValue(row())
    renderRoute('/account/event-requests/new')
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Catering' }))
    await userEvent.selectOptions(screen.getByLabelText(/Event type/), 'birthday')
    await userEvent.type(screen.getByLabelText(/Event date/), '2027-02-14')
    await userEvent.selectOptions(screen.getByLabelText(/Town or city/), 'kabankalan-city')
    await userEvent.type(screen.getByLabelText(/Guests/), '100')
    await userEvent.click(screen.getByRole('checkbox', { name: /I agree/ }))
    const choice = screen.getByRole('checkbox', { name: /Also let other verified suppliers apply/ })
    expect(choice).not.toBeChecked()
    await userEvent.click(choice)
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    await waitFor(() => expect(vi.mocked(eventRequests.createEventRequest).mock.calls[0]?.[0]).toMatchObject({ open_to_applications: true, consent: true }))
  })

  it('ticks the first five services the plan still needs', async () => {
    vi.mocked(getPlan).mockResolvedValue(createPlan())
    vi.mocked(getPlanRecommendations).mockResolvedValueOnce({ data: [], open_categories: ['photography', 'catering', 'a', 'b', 'c', 'd'].map((slug) => ({ slug, name: slug })) })
    renderRoute(`/account/event-requests/new?plan=${PLAN_ID}`)
    expect(await screen.findByRole('checkbox', { name: 'Photography' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Catering' })).toBeChecked()
    expect(screen.getByText('Your plan still needs 6 services. The first 5 are ticked; send another request for the rest.')).toBeInTheDocument()
  })

  it('does not tick a service that a live request from the plan already asked for', async () => {
    vi.mocked(getPlan).mockResolvedValue(createPlan())
    vi.mocked(getPlanRecommendations).mockResolvedValueOnce({ data: [], open_categories: ['photography', 'catering'].map((slug) => ({ slug, name: slug })) })
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValueOnce({ data: [row({ status: 'open', categories: [{ slug: 'catering', name: 'Catering' }] }), row({ id: 'r2', status: 'cancelled', categories: [{ slug: 'photography', name: 'Photography' }] })], meta })
    renderRoute(`/account/event-requests/new?plan=${PLAN_ID}`)
    expect(await screen.findByRole('checkbox', { name: 'Photography' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Catering' })).not.toBeChecked()
  })

  it('fills the form from an event plan and links the request to it', async () => {
    vi.mocked(getPlan).mockResolvedValue(createPlan({ event_type: { slug: 'birthday', name: 'Birthday' }, location: { slug: 'kabankalan-city', name: 'City of Kabankalan' }, event_date: '2099-06-12', guest_count: 80, budget_total: '200000.00', theme: 'Garden', style: 'Rustic' }))
    vi.mocked(eventRequests.createEventRequest).mockResolvedValue(row())
    renderRoute(`/account/event-requests/new?plan=${PLAN_ID}`)
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Catering' }))
    expect(screen.getByLabelText(/Notes/)).toHaveValue('Theme: Garden\nStyle: Rustic')
    await waitFor(() => expect(screen.getByLabelText(/Town or city/)).toHaveValue('kabankalan-city'))
    await userEvent.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    await waitFor(() => expect(vi.mocked(eventRequests.createEventRequest).mock.calls[0]?.[0]).toMatchObject({ plan: PLAN_ID, event_type: 'birthday', event_date: '2099-06-12', location: 'kabankalan-city', guest_count: 80, budget_total: 200000, categories: ['catering'] }))
    expect(await screen.findByRole('link', { name: 'Back to your plan' })).toHaveAttribute('href', `/account/plans/${PLAN_ID}/proposals`)
  })

  it('asks for a service before sending, and keeps everything typed when the server refuses a field', async () => {
    vi.mocked(eventRequests.createEventRequest).mockRejectedValue(new ApiError({ message: 'Check the form.', status: 422, code: 'VALIDATION_FAILED', details: { event_date: ['Choose a later date.'] } }))
    renderRoute('/account/event-requests/new')
    const catering = await screen.findByRole('checkbox', { name: 'Catering' })
    await userEvent.selectOptions(screen.getByLabelText(/Event type/), 'birthday')
    await userEvent.type(screen.getByLabelText(/Event date/), '2027-02-14')
    await userEvent.selectOptions(screen.getByLabelText(/Town or city/), 'kabankalan-city')
    await userEvent.type(screen.getByLabelText(/Guests/), '100')
    await userEvent.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(eventRequests.createEventRequest).not.toHaveBeenCalled()
    expect(catering).toBeInvalid()

    await userEvent.click(catering)
    expect(screen.getByText('1 of 5 chosen.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('Choose a later date.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Event date/)).toHaveFocus()
    expect(screen.getByLabelText(/Guests/)).toHaveValue(100)
    expect(catering).toBeChecked()
  })

  it('tells supplier accounts that requests are for customers', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['supplier'] }))
    renderRoute('/account/event-requests/new')
    expect(await screen.findByText(/Event requests are for customer accounts/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send request' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Sign in as a customer' })).toHaveAttribute('href', '/sign-in?redirect=%2Faccount%2Fevent-requests%2Fnew')
  })
})

describe('Event requests list', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  })

  it('counts applications and stops new ones after asking', async () => {
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue({
      data: [row({ status: 'open', suppliers_found: 3, applications: 2, open_to_applications: true }), row({ id: '2', status: 'open', suppliers_found: 0, applications: 1 })], meta,
    })
    vi.mocked(eventRequests.closeApplications).mockResolvedValue(row())
    renderRoute('/account/event-requests')
    expect(await screen.findByText('Shared with 3 suppliers, 2 applied')).toBeInTheDocument()
    expect(screen.getByText('1 supplier applied')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Stop applications' }))
    expect(eventRequests.closeApplications).not.toHaveBeenCalled()
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Stop new applications?' })).getByRole('button', { name: 'Stop applications' }))
    await waitFor(() => expect(eventRequests.closeApplications).toHaveBeenCalledWith('01jrequest0000000000000001'))
    await waitFor(() => expect(eventRequests.listMyEventRequests).toHaveBeenCalledTimes(2))
  })

  it('shows status badges and cancels a live request', async () => {
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue({
      data: [
        row({ unmatched_categories: ['Catering'] }),
        row({ id: '2', status: 'expired', can_cancel: false }),
        row({ id: '3', status: 'open', suppliers_found: 3, suppliers_declined: 1, declined_categories: ['Photography'] }),
      ],
      meta: { ...meta, total: 3 },
    })
    vi.mocked(eventRequests.cancelEventRequest).mockResolvedValue(row({ status: 'cancelled', can_cancel: false }))
    renderRoute('/account/event-requests')
    expect(await screen.findByText('Request received')).toBeInTheDocument()
    expect(screen.getByText('Expired')).toBeInTheDocument()
    // WP-3.1: real lead counts and the honest no-match line (BR-158).
    // WP-3.2: declines are a count only.
    expect(screen.getByText('Shared with 3 suppliers, 1 declined')).toBeInTheDocument()
    expect(screen.getByText("We couldn't find a matching supplier for Catering yet. Our team can see your request and may follow up.")).toBeInTheDocument()
    expect(screen.getByText(/^Every supplier we asked for Photography declined\./)).toBeInTheDocument()
    const cancel = screen.getAllByRole('button', { name: 'Cancel request' })
    expect(cancel).toHaveLength(2)
    await userEvent.click(cancel[0])
    expect(eventRequests.cancelEventRequest).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this event request?' })
    expect(within(dialog).getByRole('button', { name: 'Keep it' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, cancel the request' }))
    await waitFor(() => expect(vi.mocked(eventRequests.cancelEventRequest).mock.calls[0][0]).toBe('01jrequest0000000000000001'))
  })

  it('a supplier who is also a customer finds Event requests in the menu; other suppliers are told how to get them', async () => {
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue({ data: [], meta: { ...meta, total: 0 } })
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['supplier', 'customer'] }))
    const { unmount } = renderRoute('/account/event-requests')
    const button = await screen.findByLabelText('Account menu')
    await userEvent.click(button)
    expect(within(button.parentElement!).getByRole('link', { name: 'Event requests' })).toHaveAttribute('href', '/account/event-requests')
    unmount()

    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
    renderRoute('/account/event-requests')
    expect(await screen.findByRole('link', { name: 'Sign in as a customer' })).toHaveAttribute('href', '/sign-in?redirect=%2Faccount%2Fevent-requests')
    const supplierButton = await screen.findByLabelText('Account menu')
    await userEvent.click(supplierButton)
    expect(within(supplierButton.parentElement!).queryByRole('link', { name: 'Event requests' })).toBeNull()
  })

  it('avatar menu has Event requests', async () => {
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue({ data: [], meta: { ...meta, total: 0 } })
    renderRoute('/account/event-requests')
    expect(await screen.findByText("You haven't sent any event requests yet.")).toBeInTheDocument()
    const button = await screen.findByLabelText('Account menu')
    await userEvent.click(button)
    expect(within(button.parentElement!).getByRole('link', { name: 'Event requests' })).toHaveAttribute('href', '/account/event-requests')
  })
})

describe('Admin event requests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
    vi.mocked(adminApi.listAdminEventRequests).mockResolvedValue({
      data: [{ id: '01jrequest0000000000000001', status: 'submitted', event_type: 'Birthday', event_date: '2027-02-14', location: 'City of Kabankalan', guest_count: 100, budget_total: '30000.00', categories: ['Catering', 'Photography'], unmatched_categories: [], declined_categories: [], notes: 'Garden party', created_at: '2026-12-23T08:00:00+08:00' }],
      meta,
    })
    vi.mocked(adminApi.getAdminEventRequest).mockResolvedValue({
      id: '01jrequest0000000000000001', status: 'submitted', event_type: 'Birthday', event_date: '2027-02-14', location: 'City of Kabankalan', guest_count: 100, budget_total: null, categories: ['Catering'], unmatched_categories: [], declined_categories: [], notes: null, created_at: null,
      admin_note: null, consent_given_at: null, customer: { name: 'Bea Santos', email: 'bea@example.test', mobile_number: '09171234567' },
      matched_at: '2026-12-23T08:01:00+08:00', leads: [{ supplier: { name: 'Bloom Studio', slug: 'bloom-studio' }, category: 'Catering', status: 'viewed', distributed_at: '2026-12-23T08:01:00+08:00' }],
      matches: [
        { supplier: { name: 'Bloom Studio', slug: 'bloom-studio' }, category: 'Catering', is_selected: true, rank_position: 1, reason: null },
        { supplier: { name: 'Far Caterer', slug: 'far-caterer' }, category: 'Catering', is_selected: false, rank_position: null, reason: 'location' },
      ],
    })
  })

  it('lists requests, filters by status and closes one with a note', async () => {
    vi.mocked(adminApi.decideEventRequest).mockResolvedValue({ ...(await adminApi.getAdminEventRequest('x')), status: 'closed' })
    renderRoute('/admin/event-requests')
    expect(await screen.findByText('Catering, Photography')).toBeInTheDocument()
    expect(adminApi.listAdminEventRequests).toHaveBeenLastCalledWith({ status: 'submitted' }, 1)

    await userEvent.click(screen.getByRole('button', { name: 'Follow up' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('bea@example.test')).toBeInTheDocument()
    expect(within(dialog).getByText('09171234567')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Mark closed' })).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/Follow-up note/), 'Called the customer')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark closed' }))
    await waitFor(() => expect(adminApi.decideEventRequest).toHaveBeenCalledWith('01jrequest0000000000000001', 'close', 'Called the customer'))

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'expired')
    await waitFor(() => expect(adminApi.listAdminEventRequests).toHaveBeenLastCalledWith({ status: 'expired' }, 1))
  })

  it('shows matched suppliers and runs matching again', async () => {
    vi.mocked(adminApi.rematchEventRequest).mockResolvedValue({ data: { ...(await adminApi.getAdminEventRequest('x')) }, meta: { new_leads: 0 } })
    renderRoute('/admin/event-requests')
    await userEvent.click(await screen.findByRole('button', { name: 'Follow up' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Bloom Studio · Catering · viewed')).toBeInTheDocument()
    // WP-3.2: every candidate considered, with the outcome (admins only).
    expect(within(dialog).getByRole('heading', { name: 'Candidates considered' })).toBeInTheDocument()
    expect(within(dialog).getByText('Sent the lead')).toBeInTheDocument()
    expect(within(dialog).getByText('Does not serve the town')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Run matching again' }))
    expect(await within(dialog).findByText('No new suppliers.')).toBeInTheDocument()
    expect(adminApi.rematchEventRequest).toHaveBeenCalledWith('01jrequest0000000000000001')
    // Plain admins do not get the limits form (super admin only).
    expect(screen.queryByRole('heading', { name: 'Matching limits' })).toBeNull()
  })

  it('names the services without a supplier when only some matched', async () => {
    const [item] = (await adminApi.listAdminEventRequests({})).data
    const partial = { categories: ['Catering', 'Photography'], unmatched_categories: ['Photography'] }
    vi.mocked(adminApi.listAdminEventRequests).mockResolvedValue({ data: [{ ...item, ...partial }, { ...item, id: 'none', categories: ['Venues'], unmatched_categories: ['Venues'] }], meta })
    vi.mocked(adminApi.getAdminEventRequest).mockResolvedValue({ ...(await adminApi.getAdminEventRequest('x')), ...partial })
    renderRoute('/admin/event-requests')
    // Nothing matched at all: the detail says so already.
    expect(await screen.findAllByText(/No match yet/)).toHaveLength(1)
    await userEvent.click(screen.getAllByRole('button', { name: 'Follow up' })[0])
    expect(await within(await screen.findByRole('dialog')).findByText('No match yet: Photography')).toBeInTheDocument()
  })

  it('lets an admin mark a cancelled request as spam, but not close it', async () => {
    vi.mocked(adminApi.getAdminEventRequest).mockResolvedValue({ ...(await adminApi.getAdminEventRequest('x')), status: 'cancelled' })
    vi.mocked(adminApi.decideEventRequest).mockResolvedValue({ ...(await adminApi.getAdminEventRequest('x')), status: 'rejected_spam' })
    renderRoute('/admin/event-requests')
    await userEvent.click((await screen.findAllByRole('button', { name: 'Follow up' }))[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(await within(dialog).findByLabelText(/Follow-up note/), 'Sent and cancelled in bulk')
    expect(within(dialog).queryByRole('button', { name: 'Mark closed' })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: 'Run matching again' })).toBeNull()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject as spam' }))
    await waitFor(() => expect(adminApi.decideEventRequest).toHaveBeenCalledWith('01jrequest0000000000000001', 'reject-spam', 'Sent and cancelled in bulk'))
  })

  it('reloads a request another admin closed first and still says why', async () => {
    const open = await adminApi.getAdminEventRequest('x')
    vi.mocked(adminApi.getAdminEventRequest).mockReset().mockResolvedValueOnce(open).mockResolvedValue({ ...open, status: 'closed' })
    vi.mocked(adminApi.decideEventRequest).mockRejectedValue(new ApiError({ message: 'This request is no longer open.', status: 409, code: 'EVENT_REQUEST_NOT_OPEN' }))
    renderRoute('/admin/event-requests')
    await userEvent.click(await screen.findByRole('button', { name: 'Follow up' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(await within(dialog).findByLabelText(/Follow-up note/), 'Called the customer')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark closed' }))

    await waitFor(() => expect(within(dialog).queryByRole('button', { name: 'Mark closed' })).not.toBeInTheDocument())
    expect(within(dialog).getByText('This request is no longer open.')).toBeInTheDocument()
  })

  it('lets a super admin edit the matching limits', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['super_admin'], suppliers: [] }))
    vi.mocked(adminApi.getMatchingSettings).mockResolvedValue({ suppliers_per_category: 5, monthly_lead_cap: 20 })
    vi.mocked(adminApi.updateMatchingSettings).mockResolvedValue({ suppliers_per_category: 4, monthly_lead_cap: 20 })
    renderRoute('/admin/event-requests')
    const perService = await screen.findByLabelText(/Suppliers per service/)
    expect(perService).toHaveValue(5)
    await userEvent.clear(perService)
    await userEvent.type(perService, '4')
    await userEvent.click(screen.getByRole('button', { name: 'Save limits' }))
    await waitFor(() => expect(vi.mocked(adminApi.updateMatchingSettings).mock.calls[0][0]).toEqual({ suppliers_per_category: 4, monthly_lead_cap: 20 }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('has a nav entry', async () => {
    renderRoute('/admin/event-requests')
    expect(await screen.findByRole('link', { name: 'Event requests' })).toHaveAttribute('href', '/admin/event-requests')
  })
})

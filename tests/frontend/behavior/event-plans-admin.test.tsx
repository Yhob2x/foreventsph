import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as adminPlans from '@/lib/admin/event-plans-api'
import * as adminReports from '@/lib/admin/reports-api'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { createPlanCard, createPublishedPlan } from '../fixtures/published-plan'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/event-plans-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/event-plans-api')>()),
  listAdminEventPlans: vi.fn(), getAdminEventPlan: vi.fn(), decideEventPlan: vi.fn(), getEventPlanReport: vi.fn(), getPlannerWeights: vi.fn(), savePlannerWeights: vi.fn(),
}))
vi.mock('@/lib/admin/reports-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/reports-api')>()), listReports: vi.fn(), decideReport: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => [{ slug: 'wedding', name: 'Wedding' }]), listLocations: vi.fn(async () => []),
}))

const ID = '01jtemplate000000000000001'
const summary = { id: ID, state: 'private' as const, has_live_version: false, open_reports: 0, views: 0, copies: 0, slug: null, creator: { id: '01juser000000000000000001', account_name: 'Bea Santos', publishing_suspended: false } }
const detail = (overrides: Partial<adminPlans.AdminEventPlanDetail> = {}): adminPlans.AdminEventPlanDetail => ({
  ...summary,
  version: { number: 2, status: 'pending', is_live: false },
  content: createPublishedPlan({ suppliers: [] }),
  versions: [{ number: 2, visibility: 'public', status: 'pending', is_live: false, submitted_at: '2026-12-24T10:00:00+08:00', reviewed_at: null, reviewed_by: null, reason: null }],
  history: [{ action: 'event_plan.hidden', by: 'Test Admin', reason: 'Copied photos', at: '2026-12-23T10:00:00+08:00', changes: { status: { before: 'public', after: 'hidden' } } }],
  ...overrides,
})
const admin = (permissions: string[] = []) => createMe({ roles: ['admin'], permissions, suppliers: [] })

beforeEach(() => {
  dismissToast()
  render(<Toaster />)
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(admin())
  vi.mocked(adminPlans.listAdminEventPlans).mockResolvedValue({ data: [{ ...createPlanCard(), ...summary }], counts: { pending: 1, reported: 4 }, meta: { current_page: 1, last_page: 1, total: 1, per_page: 20 } })
  vi.mocked(adminPlans.getAdminEventPlan).mockResolvedValue(detail())
  vi.mocked(adminPlans.decideEventPlan).mockResolvedValue()
  vi.mocked(adminReports.listReports).mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })
})

describe('Admin event plans', () => {
  it('opens a waiting plan and approves exactly the version that was read', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/admin/event-plans')
    expect(await screen.findByRole('button', { name: 'Waiting for review (1)' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Event plans, 1 waiting' })).toBeInTheDocument()
    expect(adminPlans.listAdminEventPlans).toHaveBeenCalledWith('published', 1) // what is live comes first, waiting plans one click away
    await user.click(screen.getByRole('button', { name: 'Show waiting' }))
    expect(router.state.location.search).toBe('?status=pending')
    await user.click(await screen.findByRole('button', { name: 'Open Garden wedding' }))
    expect(router.state.location.search).toBe(`?status=pending&open=${ID}`)

    expect(await screen.findByRole('heading', { level: 2, name: 'Garden wedding' })).toHaveFocus()
    expect(screen.getByText('You are reading version 2. It is not live.')).toBeInTheDocument()
    expect(screen.getByText('Event plan hidden')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hide plan' })).toBeInTheDocument() // also stops sharing by link
    await user.click(screen.getByRole('button', { name: 'Approve plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Approve plan' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Looks fine')
    await user.click(within(dialog).getByRole('button', { name: 'Approve plan' }))
    await waitFor(() => expect(adminPlans.decideEventPlan).toHaveBeenCalledWith(ID, 'approve', 'Looks fine', 2))
    // It was the last one, so the list shows again.
    expect(await screen.findByText('Garden wedding: Plan approved. Nothing else is waiting.')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?status=pending')
  })

  it('loads the plan again when its version changed meanwhile', async () => {
    const user = userEvent.setup()
    vi.mocked(adminPlans.decideEventPlan).mockRejectedValue(new ApiError({ message: 'This version is no longer waiting for a decision.', status: 409, code: 'PLAN_VERSION_CHANGED' }))
    renderRoute(`/admin/event-plans?open=${ID}`)
    await user.click(await screen.findByRole('button', { name: 'Reject plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reject plan' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Blurry photos')
    await user.click(within(dialog).getByRole('button', { name: 'Reject plan' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('no longer waiting')
    await waitFor(() => expect(adminPlans.getAdminEventPlan).toHaveBeenCalledTimes(2))
  })

  it('offers what fits: restore for a hidden plan, allow for a suspended account; no version is sent', async () => {
    const user = userEvent.setup()
    vi.mocked(adminPlans.getAdminEventPlan).mockResolvedValue(detail({ state: 'hidden', has_live_version: true, version: { number: 1, status: 'approved', is_live: true }, creator: { ...summary.creator, publishing_suspended: true } }))
    renderRoute(`/admin/event-plans?open=${ID}`)
    expect(await screen.findByRole('button', { name: 'Allow publishing' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve plan' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Restore plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Restore plan' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Fixed now')
    await user.click(within(dialog).getByRole('button', { name: 'Restore plan' }))
    await waitFor(() => expect(adminPlans.decideEventPlan).toHaveBeenCalledWith(ID, 'restore', 'Fixed now', undefined))
  })
})

it('a reported plan links to its review and can be hidden', async () => {
  const user = userEvent.setup()
  vi.mocked(adminReports.decideReport).mockResolvedValue(1)
  vi.mocked(adminReports.listReports).mockResolvedValue({
    data: [{
      id: 'r1', status: 'open', reason: 'spam', details: null, reporter_email: null, created_at: null, resolved_at: null, resolution_note: null, open_reports_on_target: 2,
      target: { type: 'event_plan', supplier: null, item: null, message: null, event_plan: { id: ID, title: 'Garden wedding', slug: 'garden', creator_name: 'Bea', hidden: false } },
    }],
    meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
  })
  renderRoute('/admin/reports')
  expect(await screen.findByRole('link', { name: 'Garden wedding' })).toHaveAttribute('href', `/admin/event-plans?open=${ID}`)
  expect(screen.getByText('2 open reports on this plan')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Suspend supplier' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Hide plan' }))
  const dialog = await screen.findByRole('dialog', { name: 'Hide plan' })
  await user.type(within(dialog).getByLabelText('Note for admins'), 'Reported twice')
  await user.type(within(dialog).getByLabelText('Reason for the creator'), 'Misleading content')
  await user.click(within(dialog).getByRole('button', { name: 'Hide plan' }))
  await waitFor(() => expect(adminReports.decideReport).toHaveBeenCalledWith('r1', 'hide_plan', 'Reported twice', 'Misleading content'))
})

describe('Event planner report', () => {
  const weights = { category: 25, location: 25, quality: 20, portfolio: 15, response: 10, preferences: 5 }
  beforeEach(() => {
    vi.mocked(adminPlans.getEventPlanReport).mockResolvedValue({
      from: '2026-11-26', to: '2026-12-25', plans_created: 1200, plans_copied: 0, plans_published: 0, waiting_for_review: 0, plan_views: 0, copies_of_published: 0,
      active_planners: 0, tasks_completed: 0, suppliers_added: 0, inquiries: 0, copy_rate: null, activation_rate: 0.625, inquiry_rate: 0,
    })
    vi.mocked(adminPlans.getPlannerWeights).mockResolvedValue(weights)
  })

  it('shows a rate only when there is something to divide by, and exports the filtered plans', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.fetchMe).mockResolvedValue(admin(['data.export']))
    renderRoute('/admin/event-plan-analytics')
    expect(await screen.findByText('1,200')).toBeInTheDocument()
    expect(screen.getByText('62.5%')).toBeInTheDocument()
    expect(screen.getAllByText('Not enough data')).toHaveLength(1)
    await screen.findByRole('option', { name: 'Wedding' })
    await user.selectOptions(screen.getByLabelText('Event type'), 'wedding')
    await waitFor(() => expect(adminPlans.getEventPlanReport).toHaveBeenLastCalledWith({ event_type: 'wedding' }))
    expect(await screen.findByRole('link', { name: 'Download CSV' })).toHaveAttribute('href', '/api/v1/admin/event-plan-analytics.csv?event_type=wedding')
    expect(screen.queryByRole('heading', { name: 'Supplier suggestions in plans' })).not.toBeInTheDocument()
  })

  it('saves the suggestion points only when they add up to 100', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.fetchMe).mockResolvedValue(admin(['settings.manage']))
    vi.mocked(adminPlans.savePlannerWeights).mockImplementation(async (values) => values)
    renderRoute('/admin/event-plan-analytics')
    const service = await screen.findByLabelText('Service')
    expect(screen.queryByRole('link', { name: 'Download CSV' })).not.toBeInTheDocument()
    await user.clear(service)
    await user.type(service, '30')
    expect(screen.getByRole('button', { name: 'Save points' })).toBeDisabled()
    expect(screen.getByText('Total 105 of 100. The points must add up to 100.')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Location'))
    await user.type(screen.getByLabelText('Location'), '20')
    await user.click(screen.getByRole('button', { name: 'Save points' }))
    expect(await screen.findByText('Points saved.')).toBeInTheDocument()
    expect(vi.mocked(adminPlans.savePlannerWeights).mock.calls[0][0]).toEqual({ ...weights, category: 30, location: 20 })
  })
})

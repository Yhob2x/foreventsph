import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { activityText, countdown, moveInGroup } from '@/components/planner/plan-text'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import * as plans from '@/lib/event-plans'
import * as taxonomy from '@/lib/taxonomy/public'
import { createPlan, createPlanSummary, PLAN_ID } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(), logout: vi.fn(async () => {}) }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/event-plans')>()),
  listMyPlans: vi.fn(), getPlan: vi.fn(), createPlan: vi.fn(), addPlanSupplier: vi.fn(), addPlanItem: vi.fn(),
  getPlanRecommendations: vi.fn(async () => ({ data: [], open_categories: [] })), getPlanInvite: vi.fn(), acceptPlanInvite: vi.fn(),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []),
  listLocations: vi.fn(async () => [{ slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', psgc_code: null }]),
}))

const customer = createMe({ roles: ['customer'], suppliers: [] })
const page = (data = [createPlanSummary()], meta = {}) => ({ data, meta: { current_page: 1, last_page: 1, total: data.length, max: 20, clients: 0, ...meta } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(customer)
  vi.mocked(plans.listMyPlans).mockResolvedValue(page())
  vi.mocked(plans.getPlan).mockResolvedValue(createPlan())
})

describe('plan texts', () => {
  it('describes activity in plain words, also for actions it does not know', () => {
    const by = (action: string, subject: string | null = null) => activityText({ action, subject, by: 'Ana', at: '' })
    expect(by('tasks.completed', 'Order the cake')).toBe('Ana completed the task "Order the cake"')
    expect(by('suppliers.selected', 'Bloom Studio')).toBe('Ana marked as selected: "Bloom Studio"')
    expect(by('something.new')).toBe('Ana changed the plan')
    expect(activityText({ action: 'members.left', subject: null, by: null, at: '' })).toBe('Someone left the plan')
  })
  it('moves an item past its neighbour in the same group only', () => {
    expect(moveInGroup(['a', 'x', 'b', 'c'], ['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'x', 'a', 'c'])
    expect(moveInGroup(['a', 'x', 'b'], ['a', 'b'], 'b', 1)).toEqual(['a', 'x', 'b'])
  })
  it('counts the days', () => {
    expect([null, 0, 1, 12, -1].map(countdown)).toEqual(['No date yet', 'Today', '1 day to go', '12 days to go', '1 day ago'])
  })
})

describe('My plans', () => {
  it('shows each plan with role, date and progress', async () => {
    vi.mocked(plans.listMyPlans).mockResolvedValue(page([createPlanSummary({ role: 'viewer' })]))
    renderRoute('/account/plans')
    const card = (await screen.findByRole('link', { name: 'Garden wedding' })).closest('li')!
    expect(card).toHaveTextContent('Can view')
    expect(card).toHaveTextContent('120 days to go')
    expect(card).toHaveTextContent('1 of 3 tasks done')
    expect(screen.getByRole('link', { name: 'New plan' })).toHaveAttribute('href', '/account/plans/new')
  })
  it('offers a first plan when there is none', async () => {
    vi.mocked(plans.listMyPlans).mockResolvedValue(page([]))
    renderRoute('/account/plans')
    expect(await screen.findByRole('link', { name: 'Start a plan' })).toHaveAttribute('href', '/account/plans/new')
  })
  it('says when the limit is reached instead of offering a new plan', async () => {
    vi.mocked(plans.listMyPlans).mockResolvedValue(page([createPlanSummary()], { max: 1 }))
    renderRoute('/account/plans')
    expect(await screen.findByText(/the most one account can have/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'New plan' })).not.toBeInTheDocument()
  })
  it('lets a supplier account see shared plans, and explains how to make its own', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
    renderRoute('/account/plans')
    expect(await screen.findByRole('link', { name: 'Garden wedding' })).toBeInTheDocument()
    expect(screen.getByText(/Event plans are for customer accounts/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'New plan' })).not.toBeInTheDocument()
  })
})

describe('New plan', () => {
  const open = async (path = '/account/plans/new') => {
    const view = renderRoute(path)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Name your plan *'), 'Garden wedding')
    await user.click(screen.getByRole('radio', { name: 'Wedding' }))
    return { ...view, user }
  }

  it('makes a plan from the first step with only a name and a type', async () => {
    vi.mocked(plans.createPlan).mockResolvedValue(createPlan())
    const { user, router } = await open()
    await user.click(screen.getByRole('button', { name: 'Create plan now' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/account/plans/${PLAN_ID}`))
    expect(vi.mocked(plans.createPlan).mock.calls[0][0]).toMatchObject({ title: 'Garden wedding', event_type: 'wedding', event_date: null, budget_total: null, is_date_confirmed: false })
  })

  it('stays on the first step without a name', async () => {
    renderRoute('/account/plans/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
    expect(screen.getByText('Step 1 of 5')).toBeInTheDocument()
  })

  it('chooses no event type in advance and asks for one', async () => {
    renderRoute('/account/plans/new')
    await userEvent.type(await screen.findByLabelText('Name your plan *'), 'Party')
    screen.getAllByRole('radio').filter((radio) => radio.getAttribute('name') === 'event_type').forEach((radio) => expect(radio).not.toBeChecked())
    await userEvent.click(screen.getByRole('button', { name: 'Create plan now' }))
    expect(plans.createPlan).not.toHaveBeenCalled()
  })

  it('keeps what was typed between steps and after an error, and retries with the same key', async () => {
    vi.mocked(plans.createPlan)
      .mockRejectedValueOnce(new ApiError({ message: 'Invalid', status: 422, code: 'VALIDATION_ERROR', details: { guest_count: ['Too many guests.'] } }))
      .mockResolvedValueOnce(createPlan())
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { name: 'Date, place and budget' })).toHaveFocus()
    await user.type(screen.getByLabelText(/guests/i), '99999')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText('Name your plan *')).toHaveValue('Garden wedding')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.clear(screen.getByLabelText(/guests/i))
    await user.type(screen.getByLabelText(/guests/i), '500')
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Create plan' }))
    // Back on the step that holds the wrong value, with the value still there.
    expect(await screen.findByText('Too many guests.')).toBeVisible()
    expect(screen.getByText('Step 2 of 5')).toBeInTheDocument()
    expect(screen.getByLabelText('Guests')).toHaveValue(500)
    await user.click(screen.getByRole('button', { name: 'Create plan now' }))
    await waitFor(() => expect(plans.createPlan).toHaveBeenCalledTimes(2))
    const [first, second] = vi.mocked(plans.createPlan).mock.calls.map(([input]) => input.request_key)
    expect(second).toBe(first)
  })

  it('takes the style, services and checklist, and shows everything before making the plan', async () => {
    vi.mocked(taxonomy.listCategories).mockResolvedValue([{ slug: 'catering', name: 'Catering', description: null, icon_key: null, published_supplier_count: 0 }])
    vi.mocked(plans.createPlan).mockResolvedValue(createPlan())
    const { user } = await open()
    const next = () => user.click(screen.getByRole('button', { name: 'Next' }))
    await next()
    await user.type(screen.getByLabelText('Venue (optional)'), 'Lola’s garden')
    await user.click(screen.getByRole('checkbox', { name: 'The budget is flexible' }))
    await next()
    await user.type(screen.getByLabelText('Theme (optional)'), 'Sunset')
    await user.selectOptions(screen.getByLabelText('Indoor or outdoor'), 'outdoor')
    await user.click(screen.getByRole('button', { name: 'Add color' }))
    await user.click(screen.getByRole('button', { name: 'Add color' }))
    fireEvent.input(screen.getByLabelText('Color 2'), { target: { value: '#aabbcc' } })
    await user.click(screen.getByRole('button', { name: 'Remove color 1' }))
    await next()
    await user.click(screen.getByRole('checkbox', { name: 'Catering' }))
    await user.click(screen.getByRole('radio', { name: /Only the tasks for finding suppliers/ }))
    await next()
    expect(screen.getByRole('heading', { name: 'Check your plan' })).toHaveFocus()
    expect(screen.getByText('Sunset, Outdoor, 1 color')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change venue' }))
    expect(screen.getByLabelText('Venue (optional)')).toHaveValue('Lola’s garden')
    await user.click(screen.getByRole('button', { name: 'Create plan now' }))
    await waitFor(() => expect(plans.createPlan).toHaveBeenCalled())
    expect(vi.mocked(plans.createPlan).mock.calls[0][0]).toMatchObject({
      venue_name: 'Lola’s garden', is_budget_flexible: true, theme: 'Sunset', style: null, setting: 'outdoor', colors: ['#aabbcc'], services: ['catering'], checklist: 'services',
    })
  })

  it('adds the supplier the person came from, and says so when that fails', async () => {
    vi.mocked(plans.createPlan).mockResolvedValue(createPlan())
    vi.mocked(plans.addPlanSupplier).mockRejectedValue(new ApiError({ message: 'Gone', status: 404, code: 'NOT_FOUND' }))
    const { user } = await open('/account/plans/new?supplier=bloom-studio')
    expect(screen.getByText(/^We also add .* to this plan\. Nobody is contacted\.$/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create plan now' }))
    expect(await screen.findByRole('heading', { name: 'Your plan is ready' })).toHaveFocus()
    expect(plans.addPlanSupplier).toHaveBeenCalledWith(PLAN_ID, { supplier: 'bloom-studio' })
    expect(screen.getByRole('link', { name: 'Open your plan' })).toHaveAttribute('href', `/account/plans/${PLAN_ID}`)
  })
})

describe('Plan invite', () => {
  const token = 'a'.repeat(48)
  const path = `/event-plans/invite/${token}`
  const invite = { plan: 'Garden wedding', owner_name: 'Bea', role: 'editor' as const, email_hint: 'a***@example.test' }

  it('sends a guest to sign in and back', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(plans.getPlanInvite).mockResolvedValue(invite)
    renderRoute(path)
    expect(await screen.findByRole('heading', { name: 'Join "Garden wedding"' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in to join' })).toHaveAttribute('href', `/sign-in?redirect=${encodeURIComponent(path)}`)
  })
  it('shows why another account cannot join, then opens the plan for the right one', async () => {
    vi.mocked(plans.getPlanInvite).mockResolvedValue(invite)
    vi.mocked(plans.acceptPlanInvite)
      .mockRejectedValueOnce(new ApiError({ message: 'This invite is for another account.', status: 403, code: 'INVITE_OTHER_ACCOUNT' }))
      .mockResolvedValueOnce(PLAN_ID)
    const { router } = renderRoute(path)
    await userEvent.click(await screen.findByRole('button', { name: 'Join plan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This invite is for another account.')
    expect(screen.getByRole('button', { name: 'Use another account' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Join plan' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/account/plans/${PLAN_ID}`))
  })
  it('explains a link that is used, expired or unknown', async () => {
    vi.mocked(plans.getPlanInvite).mockRejectedValue(new ApiError({ message: 'Not found', status: 404, code: 'NOT_FOUND' }))
    renderRoute(path)
    const heading = await screen.findByRole('heading', { name: 'This invite link no longer works' })
    expect(within(heading.closest('main') ?? document.body).queryByRole('button', { name: 'Join plan' })).not.toBeInTheDocument()
  })
})

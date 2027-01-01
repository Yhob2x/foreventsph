import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { daysBeforeLabel } from '@/components/event-plans/plan-labels'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import * as plans from '@/lib/event-plans'
import * as reports from '@/lib/public/reports'
import { createMe } from '../fixtures/me'
import { createPlanCard, createPublishedPlan } from '../fixtures/published-plan'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/event-plans')>()),
  listPublishedPlans: vi.fn(), getPublishedPlan: vi.fn(), recordPlanView: vi.fn(async () => {}), copyPublishedPlan: vi.fn(), getPlan: vi.fn(() => new Promise(() => {})),
}))
vi.mock('@/lib/public/reports', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/reports')>()), submitReport: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => []),
  listEventTypes: vi.fn(async () => [{ slug: 'wedding', name: 'Wedding' }]),
  listLocations: vi.fn(async () => [{ slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', psgc_code: null }]),
}))

const list = vi.mocked(plans.listPublishedPlans)
const copy = vi.mocked(plans.copyPublishedPlan)
const page = (data = [createPlanCard()], meta = {}) => ({ data, meta: { current_page: 1, last_page: 1, per_page: 12, total: data.length, ...meta } })
const PLAN = '/event-plans/garden-wedding-abc123def456'
const customer = createMe({ roles: ['customer'], suppliers: [] })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(customer)
  list.mockResolvedValue(page())
  vi.mocked(plans.getPublishedPlan).mockResolvedValue(createPublishedPlan())
})

it('says how long before the event in words', () => {
  expect([0, 1, 10, 14, 21, 60, 270, 365, -1].map(daysBeforeLabel)).toEqual([
    'On the event day', '1 day before', '10 days before', '2 weeks before', '3 weeks before', '2 months before', '9 months before', '12 months before', '1 day after',
  ])
})

describe('Event planner landing page', () => {
  it('leads to a new plan and shows real shared plans only', async () => {
    renderRoute('/event-planner')
    expect(screen.getAllByRole('link', { name: 'Start planning' })[0]).toHaveAttribute('href', '/account/plans/new')
    expect(await screen.findByRole('link', { name: 'Garden wedding' })).toHaveAttribute('href', PLAN)
  })

  it('leaves the shelf out while nothing is shared', async () => {
    list.mockResolvedValue(page([]))
    renderRoute('/event-planner')
    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: 'Start from a shared plan' })).not.toBeInTheDocument()
  })
})

describe('Discover event plans', () => {
  it('shows a card as a plan with its creator and planned budget', async () => {
    renderRoute('/event-plans')
    const card = (await screen.findByRole('link', { name: 'Garden wedding' })).closest('article')!
    for (const text of ['By Bea', '₱250,000', 'City of Kabankalan', '120 guests', '2 services', 'Used by 3 people']) expect(within(card).getByText(text)).toBeInTheDocument()
  })

  it('keeps search, filters and page in the address, and starts a new search at page 1', async () => {
    const user = userEvent.setup()
    list.mockResolvedValue(page([createPlanCard()], { current_page: 2, last_page: 3, total: 30 }))
    const { router } = renderRoute('/event-plans?q=garden&page=2')
    await screen.findByRole('option', { name: 'City of Kabankalan' })
    expect(screen.getByLabelText('Search by title or theme')).toHaveValue('garden')
    await user.type(screen.getByLabelText('Budget up to'), '300,000')
    await user.selectOptions(screen.getByLabelText('Town'), 'kabankalan-city')
    expect(Object.fromEntries(new URLSearchParams(router.state.location.search))).toEqual({ q: 'garden', max_budget: '300000', location: 'kabankalan-city' })
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'garden', max_budget: '300000', location: 'kabankalan-city', page: 1 })))

    await user.click(await screen.findByRole('button', { name: 'Next' }))
    expect(new URLSearchParams(router.state.location.search).get('page')).toBe('2')
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(router.state.location.search).toBe('')
    await waitFor(() => expect(screen.getByLabelText('Search by title or theme')).toHaveValue(''))
  })

  it('opens the filters on phones from one button that counts what is chosen', async () => {
    renderRoute('/event-plans?q=garden&max_budget=300000&min_guests=50')
    const toggle = await screen.findByRole('button', { name: 'Filters (2)' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })

  it('ignores an address the API would refuse', async () => {
    renderRoute('/event-plans?max_budget=lots&min_guests=0&sort=best&page=-1')
    await screen.findByRole('link', { name: 'Garden wedding' })
    expect(list).toHaveBeenCalledWith({ page: 1 })
  })

  it('tells "nothing shared yet" from "nothing matches"', async () => {
    list.mockResolvedValue(page([]))
    const first = renderRoute('/event-plans')
    expect(await screen.findByText('No plans have been shared yet')).toBeInTheDocument()
    expect(document.querySelector('form[aria-label="Event plans"]')).toHaveClass('hidden')
    first.unmount()
    renderRoute('/event-plans?q=beach')
    expect(await screen.findByText('No plans match your search')).toBeInTheDocument()
    expect(document.querySelector('form[aria-label="Event plans"]')).not.toHaveClass('hidden')
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
  })
})

describe('A published plan and "Use this plan"', () => {
  it('shows the plan, credits photos, marks a supplier that left, and counts one view', async () => {
    renderRoute(PLAN)
    expect(await screen.findByRole('heading', { level: 1, name: 'Garden wedding' })).toBeInTheDocument()
    expect(screen.getByText('9 months before')).toBeInTheDocument()
    expect(screen.getByText('No longer available on foreventsPh')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Photo by Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio')
    expect(plans.recordPlanView).toHaveBeenCalledTimes(1)
  })

  it('sends a guest to sign in and back to the open dialog', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    const { router } = renderRoute(PLAN)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Use this plan' }))
    expect(router.state.location.pathname + router.state.location.search).toBe(`/sign-in?redirect=${encodeURIComponent(`${PLAN}?use=1`)}`)
  })

  it('retries with the same key, also after the dialog was closed', async () => {
    const user = userEvent.setup()
    copy.mockRejectedValueOnce(new ApiError({ message: 'Cannot reach the server.', status: null, code: 'NETWORK_ERROR' }))
    copy.mockResolvedValueOnce({ id: '01jplan0000000000000000001' } as plans.Plan)
    const { router } = renderRoute(`${PLAN}?use=1`)
    let dialog = await screen.findByRole('dialog', { name: 'Use this plan' })
    await user.click(within(dialog).getByRole('button', { name: 'Make my copy' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Cannot reach the server.')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Use this plan' }))
    dialog = await screen.findByRole('dialog', { name: 'Use this plan' })
    const title = within(dialog).getByLabelText('Name of your plan')
    await user.clear(title)
    await user.type(title, 'Our day')
    await user.type(within(dialog).getByLabelText('Guests'), '80')
    await user.type(within(dialog).getByLabelText('Total budget (PHP)'), '150,000')
    await user.click(within(dialog).getByRole('button', { name: 'Make my copy' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/account/plans/01jplan0000000000000000001'))
    expect(router.state.location.search).toBe('?copied=1')
    // Nothing of the creator's own event is sent: only what this person typed.
    expect(copy.mock.calls[1]).toEqual(['garden-wedding-abc123def456', { request_key: copy.mock.calls[0][1].request_key, title: 'Our day', event_date: null, event_time: null, location: null, guest_count: 80, budget_total: '150000' }])
  })

  it.each([
    [new ApiError({ message: 'Not found', status: 404, code: 'NOT_FOUND' }), 'This plan is no longer shared, so it cannot be used.'],
    [new ApiError({ message: 'You can have up to 20 plans. Delete one you no longer need first.', status: 409, code: 'PLAN_LIMIT_REACHED' }), 'You can have up to 20 plans.'],
    [new ApiError({ message: 'Too many requests. Please wait and try again.', status: 429, code: 'RATE_LIMITED' }), 'Too many requests.'],
  ])('explains a refused copy: %s', async (error, text) => {
    copy.mockRejectedValue(error)
    renderRoute(`${PLAN}?use=1`)
    const dialog = await screen.findByRole('dialog', { name: 'Use this plan' })
    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Make my copy' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(text)
    expect(!!within(dialog).queryByRole('link', { name: 'Go to my plans' })).toBe(error.code === 'PLAN_LIMIT_REACHED')
  })

  it('puts a refused field beside its input, and a used-up key is replaced', async () => {
    const user = userEvent.setup()
    copy.mockRejectedValueOnce(new ApiError({ message: 'Invalid', status: 422, code: 'VALIDATION_ERROR', details: { event_date: ['The event date cannot be in the past.'] } }))
    copy.mockRejectedValue(new ApiError({ message: 'Already used.', status: 409, code: 'REQUEST_KEY_USED' }))
    renderRoute(`${PLAN}?use=1`)
    const dialog = await screen.findByRole('dialog', { name: 'Use this plan' })
    const send = within(dialog).getByRole('button', { name: 'Make my copy' })
    await user.click(send)
    expect(await within(dialog).findByText('The event date cannot be in the past.')).toBeInTheDocument()
    await waitFor(() => expect(within(dialog).getByLabelText('Event date')).toHaveFocus())
    await user.click(send)
    await within(dialog).findByText('Already used.')
    await user.click(send)
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(3))
    const keys = copy.mock.calls.map(([, input]) => input.request_key)
    expect(keys[0]).toBe(keys[1])
    expect(keys[2]).not.toBe(keys[1])
  })

  it('tells a supplier account how to become a customer instead of showing the form', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
    renderRoute(`${PLAN}?use=1`)
    const dialog = await screen.findByRole('dialog', { name: 'Use this plan' })
    expect(within(dialog).getByRole('link', { name: 'Sign in as a customer' })).toHaveAttribute('href', `/sign-in?redirect=${encodeURIComponent(`${PLAN}?use=1`)}`)
    expect(within(dialog).queryByRole('button', { name: 'Make my copy' })).not.toBeInTheDocument()
  })

  it('reports the plan, and says when it is unlisted or gone', async () => {
    const user = userEvent.setup()
    vi.mocked(reports.submitReport).mockResolvedValue('Thanks')
    vi.mocked(plans.getPublishedPlan).mockResolvedValue(createPublishedPlan({ is_listed: false }))
    const view = renderRoute(PLAN)
    expect(await screen.findByText(/^Unlisted: only people with the link/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Report this plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Report this plan' })
    await user.click(within(dialog).getByRole('radio', { name: 'Spam or misleading' }))
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))
    await waitFor(() => expect(reports.submitReport).toHaveBeenCalledWith({ target: { type: 'event_plan', slug: 'garden-wedding-abc123def456' }, reason: 'spam' }))
    view.unmount()

    vi.mocked(plans.getPublishedPlan).mockRejectedValue(new ApiError({ message: 'Not found', status: 404, code: 'NOT_FOUND' }))
    renderRoute(PLAN)
    expect(await screen.findByRole('heading', { name: 'Plan not found' })).toBeInTheDocument()
  })
})

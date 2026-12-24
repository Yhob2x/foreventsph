import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as plans from '@/lib/event-plans'
import { createPlan, createTask, createViewerPlan, PLAN_ID } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/event-plans')>()),
  getPlan: vi.fn(), addPlanItem: vi.fn(), updatePlanItem: vi.fn(), reorderPlanItems: vi.fn(), getPlanRecommendations: vi.fn(async () => ({ data: [], open_categories: [] })),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []) }))

const base = `/account/plans/${PLAN_ID}`

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  vi.mocked(plans.getPlan).mockResolvedValue(createPlan())
  for (const change of [plans.addPlanItem, plans.updatePlanItem, plans.reorderPlanItems]) vi.mocked(change).mockResolvedValue(createPlan())
})

describe('Event day', () => {
  it('shows times and places, and moves only entries at the same time', async () => {
    renderRoute(`${base}/event-day`)
    expect(await screen.findByText('Ana Reyes · Chapel')).toBeInTheDocument()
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

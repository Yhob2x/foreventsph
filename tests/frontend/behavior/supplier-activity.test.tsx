import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as pointsApi from '@/lib/supplier/points-api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn(), getInquiries: vi.fn(), getLeads: vi.fn(),
}))
vi.mock('@/lib/supplier/recognition-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/recognition-api')>()),
  getRecognition: vi.fn(async () => ({ level: { number: 1, name: 'Newcomer' }, levels: ['Newcomer'], next: null, badges: [], to_earn: [] })),
}))
vi.mock('@/lib/supplier/points-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/points-api')>()), getPoints: vi.fn() }))
vi.mock('@/lib/supplier/stats-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/stats-api')>()), getSupplierStats: vi.fn(async () => { throw new Error('not needed here') }),
}))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []),
}))

const page = { data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness({ status: 'published' }))
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements())
  vi.mocked(supplierApi.getInquiries).mockResolvedValue(page)
  vi.mocked(supplierApi.getLeads).mockResolvedValue(page)
})

describe('supplier activity card', () => {
  it('shows private points, weekly streaks and the latest real actions, with no leaderboard or pressure', async () => {
    vi.mocked(pointsApi.getPoints).mockResolvedValue({
      total: 45, this_week: 10, current_streak: 3, best_streak: 5,
      recent: [
        { kind: 'inquiry_answered_fast', description: 'Replied to an inquiry within 24 hours', points: 10, occurred_at: '2026-12-23T02:00:00+00:00' },
        { kind: 'work_published', description: 'Published new work', points: 5, occurred_at: '2026-12-20T02:00:00+00:00' },
      ],
    })
    renderRoute('/supplier/test-supplier/recognition')

    const card = await screen.findByRole('region', { name: 'Activity' })
    expect(await within(card).findByText('45')).toBeInTheDocument()
    expect(within(card).getByText('Total points').nextSibling).toHaveTextContent('45')
    expect(within(card).getByText('This week').nextSibling).toHaveTextContent('10')
    expect(within(card).getByText('Weekly streak').nextSibling).toHaveTextContent('3 weeks')
    expect(within(card).getByText('Best streak').nextSibling).toHaveTextContent('5 weeks')
    const recent = within(within(card).getByRole('list', { name: 'Recent points' })).getAllByRole('listitem')
    expect(recent[0]).toHaveTextContent('Replied to an inquiry within 24 hours')
    expect(recent[0]).toHaveTextContent('23 Dec 2026')
    expect(recent[0]).toHaveTextContent('+10')
    expect(within(card).getByText(/Points are private and only show your own activity/)).toBeInTheDocument()
    expect(within(card).queryByText(/leaderboard|lose|don't miss|hurry/i)).not.toBeInTheDocument()
  })

  it('says how points are earned before there are any', async () => {
    vi.mocked(pointsApi.getPoints).mockResolvedValue({ total: 0, this_week: 0, current_streak: 0, best_streak: 0, recent: [] })
    renderRoute('/supplier/test-supplier/recognition')

    const card = await screen.findByRole('region', { name: 'Activity' })
    expect(await within(card).findByText(/No points yet/)).toBeInTheDocument()
    expect(within(card).getByText('Weekly streak').nextSibling).toHaveTextContent('0 weeks')
  })
})

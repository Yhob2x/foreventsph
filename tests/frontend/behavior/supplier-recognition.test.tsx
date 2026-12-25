import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as pointsApi from '@/lib/supplier/points-api'
import * as rankingsApi from '@/lib/supplier/rankings-api'
import * as recognitionApi from '@/lib/supplier/recognition-api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn(), getInquiries: vi.fn(), getLeads: vi.fn(),
}))
vi.mock('@/lib/supplier/recognition-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/recognition-api')>()), getRecognition: vi.fn() }))
vi.mock('@/lib/supplier/rankings-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/rankings-api')>()), getSupplierRankings: vi.fn() }))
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
  vi.mocked(rankingsApi.getSupplierRankings).mockResolvedValue({ places: [], lists: [], open_inquiries: 0, share_visits_30d: 0 })
  vi.mocked(pointsApi.getPoints).mockResolvedValue({ total: 50, this_week: 12, current_streak: 2, best_streak: 3, recent: [] })
})

const levels = ['Newcomer', 'Emerging', 'Established', 'Professional', 'Elite']

describe('supplier level and badges', () => {
  it('shows the level track, progress to the next level, challenges with actions, and badges earned and to earn', async () => {
    const user = userEvent.setup()
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({
      level: { number: 2, name: 'Emerging' }, levels,
      next: { number: 3, name: 'Established', met: 2, total: 4, requirements: [
        { key: 'published', label: 'Profile published', met: true, action: null },
        { key: 'completeness', label: 'Profile 100% complete', met: true, action: 'profile' },
        { key: 'verified', label: 'Verified business', met: false, action: 'verification' },
        { key: 'days_published', label: '3 months on foreventsPh', met: false, action: null },
      ] },
      badges: [{ key: 'complete_profile', label: 'Complete profile', description: 'Every part of the profile is filled in.' }],
      to_earn: [{ key: 'verified', label: 'Verified', description: 'An admin checked evidence that this business is real.' }],
    })
    renderRoute('/supplier/test-supplier/recognition')

    const section = await screen.findByRole('region', { name: 'Your level' })
    expect(await within(section).findByText('Level 2 of 5')).toBeInTheDocument()
    const track = within(within(section).getByRole('list', { name: 'Levels' })).getAllByRole('listitem')
    expect(track).toHaveLength(5)
    expect(track[1]).toHaveAttribute('aria-current', 'step')
    expect(track[0]).toHaveTextContent('Newcomer, reached')
    expect(track[4]).toHaveTextContent('Elite, not yet')
    expect(within(section).getByRole('progressbar', { name: 'Progress to Established' })).toHaveAttribute('aria-valuenow', '2')
    expect(within(section).getByText('2 of 4 done')).toBeInTheDocument()

    // Unmet requirements are challenges: a reason and a button to the screen that fixes it; time-only ones have no button.
    const todo = within(section).getByRole('list', { name: 'To reach Established' })
    expect(within(todo).getByRole('link', { name: 'Get verified: Verified business' })).toHaveAttribute('href', '/supplier/test-supplier/verification')
    expect(within(todo).getByText('3 months on foreventsPh')).toBeInTheDocument()
    expect(within(todo).getAllByRole('link')).toHaveLength(1)
    expect(within(todo).queryByText('Profile 100% complete')).not.toBeInTheDocument()

    // Met requirements wait under Done.
    await user.click(within(section).getByText('Done (2)'))
    expect(within(section).getByText('Profile 100% complete')).toBeVisible()

    const badges = within(screen.getByRole('region', { name: 'Badges' })).getByRole('list', { name: 'Badges' })
    expect(within(badges).getByText('Complete profile')).toBeInTheDocument()
    expect(within(badges).getAllByRole('listitem')[1]).toHaveTextContent('Verified, not earned yet')
    expect(within(badges).getByText('To earn: An admin checked evidence that this business is real.')).toBeInTheDocument()
    expect(within(section).getByText(/Only you see your level/)).toBeInTheDocument()
  })

  it('offers untracked ways to get noticed as plain links, never as done', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({ level: { number: 1, name: 'Newcomer' }, levels, next: null, badges: [], to_earn: [] })
    renderRoute('/supplier/test-supplier/recognition')

    const section = await screen.findByRole('region', { name: 'Badges' })
    expect(await within(section).findByRole('link', { name: 'Share your profile with a promo image' })).toHaveAttribute('href', '/supplier/test-supplier/promo')
    expect(within(section).getByRole('link', { name: 'Update your services and prices' })).toHaveAttribute('href', '/supplier/test-supplier/services')
    expect(within(section).queryByText(/Done/)).not.toBeInTheDocument()
  })

  it('says so at the top level and when there are no badges yet', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({ level: { number: 5, name: 'Elite' }, levels, next: null, badges: [], to_earn: [] })
    renderRoute('/supplier/test-supplier/recognition')

    expect(await screen.findByText('You have reached the top level.')).toBeInTheDocument()
    expect(screen.getByText(/No badges yet/)).toBeInTheDocument()
  })
})

const held = {
  list: 'top' as const, rank: 3, title: 'Most appreciated photography suppliers', period: 'Last 90 days, as of 24 Dec 2026', url: '/rankings/top?category=photography',
  share_url: 'http://localhost:8000/rankings/top/share/test-supplier?category=photography&ref=share-rank', image_url: 'http://localhost:8000/x.png', square_image_url: 'http://localhost:8000/x.png?size=square',
  badge: { image_url: 'http://localhost:8000/rankings/badge/token.svg', link_url: 'http://localhost:8000/rankings/top/share/test-supplier?ref=share-badge' },
}
const elite = { level: { number: 5, name: 'Elite' }, levels, next: null, badges: [], to_earn: [] }

describe('Recognition tab', () => {
  it('shows level, rankings, badges, activity and shares in that order', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue(elite)
    vi.mocked(rankingsApi.getSupplierRankings).mockResolvedValue({ places: [held], lists: [], open_inquiries: 0, share_visits_30d: 14 })
    renderRoute('/supplier/test-supplier/recognition')

    expect(await screen.findByRole('link', { name: 'Recognition' })).toHaveAttribute('aria-current', 'page')
    const shares = await screen.findByRole('region', { name: 'Your shares' })
    // A held rank does not say how long its list is, so the page states the condition only.
    expect(screen.getByText('While you hold a top 3 rank in a list of 20 or more suppliers, premium Promo Studio templates are open to you. Designs you make stay yours.')).toBeInTheDocument()
    const order = ['Your level', 'Your rankings', 'Badges', 'Activity', 'Your shares'].map((name) => screen.getByRole('region', { name }))
    for (let i = 1; i < order.length; i++) expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(shares).getByText('Thank you. Your shared links brought 14 visits in the last 30 days.')).toBeInTheDocument()
    expect(within(shares).getByRole('link', { name: 'Open Promo Studio' })).toHaveAttribute('href', '/supplier/test-supplier/promo')
  })

  it('hides a zero share count behind a gentle hint', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue(elite)
    renderRoute('/supplier/test-supplier/recognition')
    const shares = await screen.findByRole('region', { name: 'Your shares' })
    expect(await within(shares).findByText(/When people open a link you shared/)).toBeInTheDocument()
    expect(within(shares).queryByText(/brought/)).not.toBeInTheDocument()
  })
})

describe('Dashboard recognition summary', () => {
  it('shows level, best rank held now and points this week, with a link to the tab, and no full sections', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue(elite)
    vi.mocked(rankingsApi.getSupplierRankings).mockResolvedValue({ places: [{ ...held, rank: 7, title: 'Most viewed suppliers' }, held], lists: [], open_inquiries: 0, share_visits_30d: 0 })
    renderRoute('/supplier/test-supplier/dashboard')

    const summary = await screen.findByRole('region', { name: 'Recognition' })
    expect(await within(summary).findByText('Elite')).toBeInTheDocument()
    expect(await within(summary).findByText('#3 in Most appreciated photography suppliers')).toBeInTheDocument()
    expect(await within(summary).findByText('12')).toBeInTheDocument()
    expect(within(summary).getByRole('link', { name: 'See all recognition' })).toHaveAttribute('href', '/supplier/test-supplier/recognition')
    expect(screen.queryByRole('region', { name: 'Your level' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your rankings' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Activity' })).not.toBeInTheDocument()
  })

  it('says plainly when not in a top 10', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue(elite)
    renderRoute('/supplier/test-supplier/dashboard')
    const summary = await screen.findByRole('region', { name: 'Recognition' })
    expect(await within(summary).findByText('Not in a top 10 yet')).toBeInTheDocument()
  })
})

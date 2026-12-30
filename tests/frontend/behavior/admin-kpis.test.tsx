import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as kpis from '@/lib/admin/kpis-api'
import type { AdminKpis } from '@/lib/admin/kpis-api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/kpis-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/kpis-api')>()), getKpis: vi.fn() }))

const none = { value: null, numerator: 0, denominator: 0 }
const empty: AdminKpis = {
  days: 30, from: '2026-11-24', to: '2026-12-23',
  supply: { published: 0, without_facebook_page: { count: 3, not_submitted: 4 }, by_category_area: [], verified_share: none, median_completeness: { value: null, sample: 0 }, median_days_to_publication: { value: null, sample: 0 } },
  demand: {
    inquiries: 0, event_requests: 0, by_month: [], matched_suppliers_per_request: { value: null, requests: 0 },
    response_rate: { ...none, min_sample: 5 }, median_first_response_hours: { value: null, sample: 0 }, proposal_acceptance: none,
    self_reported_bookings: 0, spam_rate: none, profile_to_inquiry: none,
  },
  growth: { new_customers: 0, new_suppliers: 0, funnel: { created: 0, submitted: 0, published: 0, verified: 0 }, paying_now: 0, trials_now: 0, trials_started: 0, trial_conversion: none, churn: none },
  discovery: { searches: 0, zero_result_searches: 0, top_terms: [], top_categories: [], top_locations: [], most_viewed_suppliers: [], share_visits: 7 },
}

const tile = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement as HTMLElement

describe('Admin KPI report (WP-3.5)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
  })

  it('shows "Not enough data" instead of a number when nothing is recorded', async () => {
    vi.mocked(kpis.getKpis).mockResolvedValue(empty)
    renderRoute('/admin/kpis')

    expect(await screen.findByRole('heading', { level: 1, name: 'KPI report' })).toBeInTheDocument()
    expect(await screen.findByText('Published suppliers')).toBeInTheDocument()
    for (const label of ['Verified share', 'Supplier response rate', 'Proposal acceptance', 'Spam or invalid', 'Median first response']) {
      expect(within(tile(label)).getByText('Not enough data')).toBeInTheDocument()
    }
    expect(within(tile('Supplier response rate')).getByText('Shown from 5 inquiries and leads, guests left out; 0 so far')).toBeInTheDocument()
    expect(within(tile('Visits from shared links')).getByText('7')).toBeInTheDocument()
    expect(within(tile('No Facebook link')).getByText('3')).toBeInTheDocument()
    expect(within(tile('No Facebook link')).getByText('Of 4 businesses not submitted, now')).toBeInTheDocument()
    expect(screen.queryByText(/NaN|0%/)).not.toBeInTheDocument()
    expect(kpis.getKpis).toHaveBeenCalledWith(30)
  })

  it('shows recorded figures and switches the period', async () => {
    vi.mocked(kpis.getKpis).mockResolvedValue({
      ...empty,
      supply: { ...empty.supply, published: 2, verified_share: { value: 0.5, numerator: 1, denominator: 2 }, by_category_area: [{ category: 'Photography', area: 'City of Kabankalan', suppliers: 2 }] },
      demand: { ...empty.demand, inquiries: 3, response_rate: { value: 0.8, numerator: 4, denominator: 5, min_sample: 5 } },
      discovery: { ...empty.discovery, searches: 2, top_terms: [{ label: 'wedding photos', searches: 2 }], most_viewed_suppliers: [{ name: 'Bloom Studio', slug: 'bloom-studio', views: 12 }] },
    })
    const user = userEvent.setup()
    const { router } = renderRoute('/admin/kpis')

    expect(within(await waitFor(() => tile('Verified share'))).getByText('50%')).toBeInTheDocument()
    expect(within(tile('Verified share')).getByText('1 of 2')).toBeInTheDocument()
    expect(within(tile('Supplier response rate')).getByText('80%')).toBeInTheDocument()
    // What people search for stands only in the Search report (WP-9.21).
    expect(screen.queryByRole('cell', { name: 'wedding photos' })).not.toBeInTheDocument()
    const tabs = within(within(screen.getByRole('main')).getByRole('navigation', { name: 'Figures' }))
    expect(tabs.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/admin/kpis', '/admin/market', '/admin/search', '/admin/event-plan-analytics'])
    expect(tabs.getByRole('link', { name: 'KPIs' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('cell', { name: 'Bloom Studio' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'City of Kabankalan' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Last 90 days' }))
    await waitFor(() => expect(kpis.getKpis).toHaveBeenLastCalledWith(90))
    expect(router.state.location.search).toBe('?days=90')
  })

  it('offers a retry when the report fails to load', async () => {
    vi.mocked(kpis.getKpis).mockRejectedValue(new Error('boom'))
    renderRoute('/admin/kpis')
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

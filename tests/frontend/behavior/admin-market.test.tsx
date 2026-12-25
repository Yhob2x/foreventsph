import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMe } from '@/lib/auth/api'
import { getMarketReport, type MarketReport } from '@/lib/admin/market-api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (original) => ({ ...(await original<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/market-api', async (original) => ({ ...(await original<typeof import('@/lib/admin/market-api')>()), getMarketReport: vi.fn() }))

const none = { current: 0, previous: null }
const report = (overrides: Partial<MarketReport> = {}): MarketReport => ({
  days: 30, from: '2026-11-16', to: '2026-12-15',
  changes: { searches: { current: 12, previous: 7 }, profile_views: none, inquiries: { current: 3, previous: 3 }, event_requests: { current: 1, previous: 4 }, offers_sent: none, businesses_published: none },
  journey: { made: 4, reached_a_business: 3, got_an_offer: 2, accepted_an_offer: 1, shared_contact_details: 1 },
  services: [{ name: 'Catering', businesses: 0, searches: 5, inquiries: 0, requests: 2 }, { name: 'Photography', businesses: 3, searches: 4, inquiries: 2, requests: 1 }],
  towns: [], ...overrides,
})

describe('market report', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchMe).mockResolvedValue(createMe({ roles: ['admin'], permissions: ['analytics.platform'], suppliers: [] }))
  })

  it('compares periods, follows requests and points out services nobody offers', async () => {
    vi.mocked(getMarketReport).mockResolvedValue(report())
    const user = userEvent.setup()
    renderRoute('/admin/market')

    expect(await screen.findByText('7 in the period before, 5 more now')).toBeInTheDocument()
    expect(screen.getByText('3 in the period before, the same')).toBeInTheDocument()
    expect(screen.getByText('4 in the period before, 3 fewer now')).toBeInTheDocument()
    expect(screen.getAllByText('No earlier period to compare')).toHaveLength(3)
    expect(screen.getByText('Got an offer').closest('li')).toHaveTextContent('2 (50%)')
    const table = screen.getByRole('table', { name: 'By service' })
    expect(within(table).getByRole('row', { name: /Catering/ })).toHaveTextContent('No business yet')
    expect(within(table).getByRole('row', { name: /Photography/ })).not.toHaveTextContent('No business yet')
    expect(screen.queryByRole('link', { name: 'Download CSV' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Last 90 days' }))
    await waitFor(() => expect(getMarketReport).toHaveBeenLastCalledWith(90))
  })

  it('says so when there were no requests, and offers the download to those who may export', async () => {
    vi.mocked(fetchMe).mockResolvedValue(createMe({ roles: ['super_admin'], permissions: ['analytics.platform', 'data.export'], suppliers: [] }))
    vi.mocked(getMarketReport).mockResolvedValue(report({ journey: { made: 0, reached_a_business: 0, got_an_offer: 0, accepted_an_offer: 0, shared_contact_details: 0 } }))
    renderRoute('/admin/market')
    expect(await screen.findByText('No event requests in this period.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download CSV' })).toHaveAttribute('href', expect.stringContaining('/admin/market-report.csv?days=30'))
  })
})

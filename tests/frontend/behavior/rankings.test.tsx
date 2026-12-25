import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RankingsCard } from '@/components/supplier/rankings-card'
import * as rankingsApi from '@/lib/supplier/rankings-api'
import type { RankingEntry, RankingListSummary } from '@/lib/public/rankings'
import { RankingPage } from '@/pages/public/ranking'
import { RankingsPage } from '@/pages/public/rankings'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/supplier/rankings-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/rankings-api')>()),
  getSupplierRankings: vi.fn(),
}))

const lists: RankingListSummary[] = [
  { key: 'top', title: 'Most appreciated suppliers, last 90 days', rules: ['Ranked by appreciations.', 'Each member counts at most once per supplier per week (Philippine time).'] },
  { key: 'most-viewed', title: 'Most viewed suppliers, last 30 days', rules: ['Ranked by profile views in the last 30 days.'] },
]
const entry = (rank: number, name: string): RankingEntry => ({
  rank, slug: name.toLowerCase().replace(/ /g, '-'), name, category: 'Photography', town: 'City of Kabankalan', logo_url: null, photos: [],
})

describe('Rankings hub', () => {
  it('links the lists and only the places with enough suppliers', () => {
    render(<RankingsPage lists={lists} eligible={7} minimum={5} categories={[{ slug: 'photography', name: 'Photography' }]}
      towns={[{ slug: 'kabankalan-city', name: 'City of Kabankalan' }]} pairs={[{ category: 'photography', town: 'kabankalan-city' }]} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Supplier rankings' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Most viewed suppliers, last 30 days/ })).toHaveAttribute('href', '/rankings/most-viewed')
    expect(screen.getByRole('link', { name: 'Photography' })).toHaveAttribute('href', '/rankings/top?category=photography')
    expect(screen.getByRole('link', { name: 'Photography in City of Kabankalan' })).toHaveAttribute('href', '/rankings/top?category=photography&town=kabankalan-city')
    expect(document.title).toBe('Supplier rankings · foreventsPh')
  })

  it('says honestly when there are not enough suppliers', () => {
    render(<RankingsPage lists={lists} eligible={3} minimum={5} categories={[]} towns={[]} pairs={[]} />)
    expect(screen.getByText(/Not enough suppliers to rank yet/)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Rankings' })).toBeNull()
  })
})

describe('One ranking', () => {
  it('shows ranks, names and every rule, without counts', () => {
    render(<RankingPage list="top" title={lists[0].title} rules={lists[0].rules} minimum={5} eligible={6} entries={[entry(1, 'Lens Studio'), entry(2, 'Bloom Florals')]} />)
    const items = within(screen.getByRole('list', { name: lists[0].title })).getAllByRole('listitem')
    expect(within(items[0]).getByLabelText('Rank 1')).toBeInTheDocument()
    expect(within(items[0]).getByRole('link', { name: 'Lens Studio' })).toHaveAttribute('href', '/suppliers/lens-studio')
    expect(within(items[1]).getByText('Photography · City of Kabankalan')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'How it is counted' })).getByText(lists[0].rules[1])).toBeInTheDocument()
    expect(screen.queryByText(/appreciations?$/)).toBeNull()
  })

  it('says so below the minimum sample', () => {
    render(<RankingPage list="top" title={lists[0].title} rules={lists[0].rules} minimum={5} eligible={2} entries={[]} />)
    expect(screen.getByText(/Not enough suppliers to rank here yet/)).toBeInTheDocument()
  })
})

describe('Your rankings card', () => {
  const api = vi.mocked(rankingsApi)
  const share = 'http://localhost:8000/rankings/top/share/lens-studio'
  beforeEach(() => {
    api.getSupplierRankings.mockReset().mockResolvedValue({
      places: [{ list: 'top', rank: 3, title: 'Most appreciated suppliers, last 90 days', period: 'Last 90 days, as of 24 Dec 2026', url: '/rankings/top', share_url: share, image_url: `${share}/image.png`, square_image_url: `${share}/image.png?size=square`,
        badge: { image_url: 'http://localhost:8000/rankings/badge/abc123token.svg', link_url: 'http://localhost:8000/rankings/top/share/lens-studio?ref=share-badge' } }],
      lists, open_inquiries: 2, share_visits_30d: 0,
    })
  })

  it('shows the held rank with share actions and real next steps', async () => {
    const user = userEvent.setup()
    renderWithQueryClient(<RankingsCard businessId="01jbiz" slug="lens-studio" />)
    expect(await screen.findByRole('link', { name: '#3 in Most appreciated suppliers, last 90 days' })).toHaveAttribute('href', '/rankings/top')
    expect(screen.getByRole('link', { name: 'Download image' })).toHaveAttribute('href', `${share}/image.png?download=1`)
    expect(screen.getByRole('link', { name: 'Share on Facebook' })).toHaveAttribute('href', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(share)}`)
    expect(screen.getByRole('link', { name: 'Answer 2 open inquiries' })).toHaveAttribute('href', '/supplier/lens-studio/inquiries')
    expect(screen.getByText('Your plan, badges and points never change your rank.')).toBeInTheDocument()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(writeText).toHaveBeenCalledWith(share)
    expect(screen.getByText('Ranked · Last 90 days, as of 24 Dec 2026')).toBeInTheDocument()
  })

  it('gives a website badge snippet to copy, linking back through a counted share link', async () => {
    const user = userEvent.setup()
    renderWithQueryClient(<RankingsCard businessId="01jbiz" slug="lens-studio" />)
    await user.click(await screen.findByText('Add a badge to your website'))
    const snippet = '<a href="http://localhost:8000/rankings/top/share/lens-studio?ref=share-badge"><img src="http://localhost:8000/rankings/badge/abc123token.svg" alt="#3 in Most appreciated suppliers, last 90 days on foreventsPh" height="52"></a>'
    expect(screen.getByRole('textbox')).toHaveValue(snippet)
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(screen.getByRole('button', { name: 'Copy badge code' }))
    expect(writeText).toHaveBeenCalledWith(snippet)
    expect(await screen.findByText('Badge code copied')).toBeInTheDocument()
  })

  it('says plainly when not in a top 10', async () => {
    api.getSupplierRankings.mockResolvedValue({ places: [], lists, open_inquiries: 0, share_visits_30d: 0 })
    renderWithQueryClient(<RankingsCard businessId="01jbiz" slug="lens-studio" />)
    expect(await screen.findByText('Not in a top 10 yet.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /open inquir/ })).toBeNull()
  })
})

vi.mock('@/lib/admin/rankings-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/rankings-api')>()),
  getRankingReview: vi.fn(), excludeFromRankings: vi.fn(), restoreToRankings: vi.fn(),
}))

vi.mock('@/lib/admin/messages-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/messages-api')>()),
  searchSuppliers: vi.fn(async () => [{ id: '01jbloom', slug: 'bloom-florals', name: 'Bloom Florals' }]),
}))

describe('Admin rankings review', () => {
  beforeEach(() => {
    dismissToast()
    render(<Toaster />)
  })

  it('lists flags and exclusions, and leaves a business out with a reason', async () => {
    const admin = vi.mocked(await import('@/lib/admin/rankings-api'))
    const { AdminRankingsPage } = await import('@/pages/admin/rankings')
    const lens = { id: '01jlens', slug: 'lens-studio', name: 'Lens Studio', excluded_at: null }
    admin.getRankingReview.mockResolvedValue({ flags: [{ id: 1, flagged_at: null, week: '2027-01-18', counted_this_week: 15, previous_weekly_average: 1, supplier: lens }], excluded: [] })
    admin.excludeFromRankings.mockResolvedValue({ flags: [], excluded: [{ ...lens, excluded_at: '2027-01-20T00:00:00Z', reason: 'Confirmed fake accounts' }] })
    const user = userEvent.setup()
    renderWithQueryClient(<AdminRankingsPage />)
    expect(await screen.findByText(/Week of 18 Jan 2027: 15 counted, previous weekly average 1/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Leave out Lens Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave out of rankings' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Confirmed fake accounts')
    await user.click(within(dialog).getByRole('button', { name: 'Leave out' }))
    expect(admin.excludeFromRankings).toHaveBeenCalledWith('lens-studio', 'Confirmed fake accounts')
    expect(await screen.findByText('Lens Studio is left out of rankings.')).toBeInTheDocument()
    expect(screen.getByText('Confirmed fake accounts · Since 20 Jan 2027')).toBeInTheDocument()

    // Restore asks for its own reason.
    admin.restoreToRankings.mockResolvedValue({ flags: [], excluded: [] })
    await user.click(screen.getByRole('button', { name: 'Restore Lens Studio' }))
    const restore = await screen.findByRole('dialog', { name: 'Restore to rankings' })
    expect(within(restore).getByRole('button', { name: 'Restore' })).toBeDisabled()
    await user.type(within(restore).getByLabelText('Reason'), 'Reviewed again, real')
    await user.click(within(restore).getByRole('button', { name: 'Restore' }))
    expect(admin.restoreToRankings).toHaveBeenCalledWith('01jlens', 'Reviewed again, real')
    expect(await screen.findByText('Lens Studio counts in rankings again.')).toBeInTheDocument()
  })

  it('finds the business to leave out by name', async () => {
    const admin = vi.mocked(await import('@/lib/admin/rankings-api'))
    const { AdminRankingsPage } = await import('@/pages/admin/rankings')
    admin.getRankingReview.mockResolvedValue({ flags: [], excluded: [] })
    admin.excludeFromRankings.mockReset().mockResolvedValue({ flags: [], excluded: [] })
    const user = userEvent.setup()
    renderWithQueryClient(<AdminRankingsPage />)
    expect(await screen.findByRole('button', { name: 'Leave out' })).toBeDisabled()
    await user.type(screen.getByLabelText('Find business'), 'Bloom')
    await user.click(await screen.findByRole('button', { name: /Bloom Florals/ }))
    await user.click(screen.getByRole('button', { name: 'Leave out' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Reason'), 'Confirmed fake accounts')
    await user.click(within(dialog).getByRole('button', { name: 'Leave out' }))
    expect(admin.excludeFromRankings).toHaveBeenCalledWith('bloom-florals', 'Confirmed fake accounts')
  })
})

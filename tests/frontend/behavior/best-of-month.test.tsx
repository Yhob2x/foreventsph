import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as rankingApi from '@/lib/admin/monthly-ranking-api'
import { router } from '../support/inertia'
import { AdminBestOfMonthPage } from '@/pages/admin/best-of-month'
import { BestOfMonthPage } from '@/pages/public/best-of-month'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/admin/monthly-ranking-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/monthly-ranking-api')>()),
  getMonthlyRanking: vi.fn(), leaveOut: vi.fn(), restoreWork: vi.fn(), publishRanking: vi.fn(), unpublishRanking: vi.fn(), getMonthlyRecap: vi.fn(),
}))

const api = vi.mocked(rankingApi)
const entry = (rank: number, id: string, name: string, appreciations: number): rankingApi.RankingEntry => ({
  rank, id, caption: 'Garden wedding', alt_text: `Work ${rank}`,
  image: { url: `https://cdn.example.test/${id}.webp`, width: 800, height: 600 },
  appreciations, supplier: { slug: name.toLowerCase().replace(/ /g, '-'), name, category: 'Photography' },
})
const entries = [entry(1, '01jrank000000000000000001', 'Lens Studio', 12), entry(2, '01jrank000000000000000002', 'Bloom Florals', 1)]
const catering: rankingApi.CategoryList = {
  slug: 'catering', name: 'Catering',
  entries: [entry(1, '01jrank000000000000000003', 'Kusina Uno', 3), entry(2, '01jrank000000000000000004', 'Kusina Dos', 2), entry(3, '01jrank000000000000000005', 'Kusina Tres', 1)],
}
const draft: rankingApi.MonthlyRanking = {
  month: '2026-11', title: 'Best of November 2026', label: 'November 2026', status: 'draft', published_at: null, month_ended: true,
  entries, categories: [], excluded: [], public_url: null, share_url: null, image_url: null, square_image_url: null,
}
const url = 'http://localhost:8000/best-of/2026-11'
const published: rankingApi.MonthlyRanking = {
  ...draft, status: 'published', published_at: '2026-12-02T00:00:00+00:00',
  public_url: url, share_url: `${url}?ref=share-bestof`, image_url: `${url}/image.png?v=abc`, square_image_url: `${url}/image.png?size=square&v=abc`,
}

describe('Admin Best of the month', () => {
  beforeEach(() => {
    dismissToast()
    render(<Toaster />)
    api.getMonthlyRanking.mockReset().mockResolvedValue(draft)
    api.leaveOut.mockReset().mockResolvedValue({ ...draft, entries: [{ ...entries[1], rank: 1 }], excluded: [{ id: entries[0].id, caption: 'Garden wedding', supplier: 'Lens Studio' }] })
    api.restoreWork.mockReset().mockResolvedValue(draft)
    api.unpublishRanking.mockReset().mockResolvedValue(draft)
    api.publishRanking.mockReset().mockResolvedValue(published)
    router.visit('/admin/best-of?month=2026-11') // without it the page opens last month, which moves with the calendar
    api.getMonthlyRecap.mockReset().mockResolvedValue({ month: '2026-11', best_of: null, leaders: [], caption: '' })
  })

  it('previews real counts, leaves a work out and restores it', async () => {
    const user = userEvent.setup()
    renderWithQueryClient(<AdminBestOfMonthPage />)
    const list = await screen.findByRole('list', { name: 'Best of November 2026 ranking' })
    expect(within(list).getByText('12 appreciations this month')).toBeInTheDocument()
    expect(within(list).getByText('1 appreciation this month')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Leave out work by Lens Studio ranked 1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave this work out' })
    expect(within(dialog).getByRole('button', { name: 'Leave out' })).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Reason'), 'Not their own photo')
    await user.click(within(dialog).getByRole('button', { name: 'Leave out' }))
    expect(api.leaveOut).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}$/), entries[0].id, 'Not their own photo')
    const left = (await screen.findByRole('heading', { name: 'Left out' })).closest('section')!
    await user.click(within(left).getByRole('button', { name: 'Restore work by Lens Studio' }))
    expect(api.restoreWork).toHaveBeenCalledWith(expect.any(String), entries[0].id)
  })

  it('previews the category lists and leaves a work out from there', async () => {
    const user = userEvent.setup()
    api.getMonthlyRanking.mockResolvedValue({ ...draft, categories: [catering] })
    renderWithQueryClient(<AdminBestOfMonthPage />)
    expect(within(await screen.findByRole('list', { name: 'Best of November 2026 ranking, Catering' })).getAllByRole('listitem')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Leave out work by Kusina Dos ranked 2 in Catering' }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave this work out' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Not their own photo')
    await user.click(within(dialog).getByRole('button', { name: 'Leave out' }))
    expect(api.leaveOut).toHaveBeenCalledWith(expect.any(String), catering.entries[1].id, 'Not their own photo')
  })

  it('publishes, then offers the share actions and unpublish', async () => {
    const user = userEvent.setup()
    renderWithQueryClient(<AdminBestOfMonthPage />)
    expect(screen.queryByRole('link', { name: 'Share on Facebook' })).toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    const publish = await screen.findByRole('dialog', { name: 'Publish Best of November 2026?' })
    expect(publish).toHaveTextContent('Every supplier on it is told.')
    expect(api.publishRanking).not.toHaveBeenCalled()
    await user.click(within(publish).getByRole('button', { name: 'Publish' }))
    expect(api.publishRanking).toHaveBeenCalledWith(expect.any(String))
    // The recap kit is built from the published list, so it loads again.
    await waitFor(() => expect(api.getMonthlyRecap).toHaveBeenCalledTimes(2))

    expect(await screen.findByRole('link', { name: 'Share on Facebook' })).toHaveAttribute('href', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${url}?ref=share-bestof`)}`)
    expect(screen.getByRole('link', { name: 'Download image' })).toHaveAttribute('href', `${url}/image.png?v=abc&download=1`)
    expect(screen.queryByRole('button', { name: /Leave out/ })).toBeNull()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(writeText).toHaveBeenCalledWith(`${url}?ref=share-bestof`)
    expect(await screen.findByText('Link copied')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Unpublish' }))
    const dialog = await screen.findByRole('dialog', { name: 'Unpublish this month' })
    expect(api.unpublishRanking).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText('Reason'), 'Wrong photo on the list')
    await user.click(within(dialog).getByRole('button', { name: 'Unpublish' }))
    expect(api.unpublishRanking).toHaveBeenCalledWith(expect.any(String), 'Wrong photo on the list')
    expect(await screen.findByRole('button', { name: 'Publish' })).toBeEnabled()
  })

  it('offers the monthly recap kit: pictures and a caption with real names and links to copy', async () => {
    const user = userEvent.setup()
    api.getMonthlyRanking.mockResolvedValue(published)
    const caption = 'Best of November 2026 on foreventsPh\n#1 Lens Studio: http://localhost:8000/suppliers/lens-studio'
    api.getMonthlyRecap.mockResolvedValue({
      month: '2026-11',
      best_of: { title: 'Best of November 2026', share_url: `${url}?ref=share-bestof`, image_url: `${url}/image.png?v=abc`, square_image_url: `${url}/image.png?size=square&v=abc`,
        entries: [{ rank: 1, name: 'Lens Studio', url: 'http://localhost:8000/suppliers/lens-studio' }] },
      leaders: [{ list: 'top', title: 'Most appreciated suppliers, last 90 days', period: 'Last 90 days, as of 24 Dec 2026', name: 'Bloom Florals',
        share_url: 'http://localhost:8000/rankings/top/share/bloom-florals?ref=share-rank', image_url: 'http://localhost:8000/rankings/top/share/bloom-florals/image.png',
        square_image_url: 'http://localhost:8000/rankings/top/share/bloom-florals/image.png?size=square' }],
      caption,
    })
    renderWithQueryClient(<AdminBestOfMonthPage />)
    const recap = (await screen.findByRole('heading', { name: 'Monthly recap' })).closest('section')!
    expect(await within(recap).findByRole('link', { name: 'Download image: Bloom Florals, Most appreciated suppliers, last 90 days' }))
      .toHaveAttribute('href', 'http://localhost:8000/rankings/top/share/bloom-florals/image.png?download=1')
    expect(within(recap).getByText('Last 90 days, as of 24 Dec 2026', { exact: false })).toBeInTheDocument()
    expect(within(recap).getByRole('textbox', { name: 'Caption' })).toHaveValue(caption)
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(within(recap).getByRole('button', { name: 'Copy caption' }))
    expect(writeText).toHaveBeenCalledWith(caption)
    expect(await screen.findByText('Caption copied')).toBeInTheDocument()
  })

  it('keeps the month in the URL and ignores an emptied field', async () => {
    renderWithQueryClient(<AdminBestOfMonthPage />)
    const month = await screen.findByLabelText('Month')
    fireEvent.change(month, { target: { value: '2026-05' } })
    await waitFor(() => expect(api.getMonthlyRanking).toHaveBeenLastCalledWith('2026-05'))
    expect(window.location.search).toBe('?month=2026-05')
    fireEvent.change(month, { target: { value: '' } })
    expect(api.getMonthlyRanking).toHaveBeenLastCalledWith('2026-05')
    expect(await screen.findByRole('list', { name: 'Best of November 2026 ranking' })).toBeInTheDocument()
  })

  it('cannot publish a month that has not ended', async () => {
    api.getMonthlyRanking.mockResolvedValue({ ...draft, month_ended: false })
    renderWithQueryClient(<AdminBestOfMonthPage />)
    expect(await screen.findByRole('button', { name: 'Publish' })).toBeDisabled()
    expect(screen.getByText(/has not ended yet/)).toBeInTheDocument()
  })
})

describe('Public Best of the month page', () => {
  it('shows the ranks, the supplier links and the never-paid note', () => {
    render(<BestOfMonthPage month="2026-11" title="Best of November 2026" label="November 2026" entries={entries} categories={[]} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Best of November 2026' })).toBeInTheDocument()
    expect(screen.getByText('Ranked by appreciations from foreventsPh members during November 2026. Rankings are never paid for.')).toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: 'Best of November 2026' })).getAllByRole('listitem')
    expect(within(items[0]).getByLabelText('Rank 1')).toBeInTheDocument()
    expect(within(items[0]).getByRole('link', { name: 'Lens Studio' })).toHaveAttribute('href', '/suppliers/lens-studio')
    expect(within(items[1]).getByText('Photography · 1 appreciation in November 2026')).toBeInTheDocument()
    // A dated "Ranked" line on every entry.
    expect(within(items[0]).getByText('Ranked #1, Best of November 2026. Never paid for.')).toBeInTheDocument()
    expect(document.title).toBe('Best of November 2026 | foreventsPh')
  })

  it('shows a list per category under the overall list', () => {
    render(<BestOfMonthPage month="2026-11" title="Best of November 2026" label="November 2026" entries={entries} categories={[catering]} />)
    const list = screen.getByRole('list', { name: 'Best of November 2026, Catering' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(list).getByText('Ranked #2 in Catering, Best of November 2026. Never paid for.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Catering' })).toBeInTheDocument()
  })

  it('says so when no work made the list', () => {
    render(<BestOfMonthPage month="2026-11" title="Best of November 2026" label="November 2026" entries={[]} categories={[]} />)
    expect(screen.getByText('No work made this list for November 2026.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})

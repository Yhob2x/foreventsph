import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AlbumCreditsDialog } from '@/components/supplier/album-credits-dialog'
import { AlbumPhotoPicker } from '@/components/supplier/album-photo-picker'
import { ApiError } from '@/lib/api'
import * as portfolioApi from '@/lib/supplier/portfolio-api'
import type { PortfolioAlbum, PortfolioItem } from '@/lib/supplier/portfolio-api'
import { renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, updatePortfolioItem: vi.fn(async () => ({})) }
})
vi.mock('@/lib/supplier/collaborators-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/collaborators-api')>()
  return { ...actual, getCredits: vi.fn(async () => []) }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []) }
})

const business = '01jbiz00000000000000000001'
const album = (id: string, title: string): PortfolioAlbum => ({
  id, title, description: null, event_type: null, location: null, event_month: null, category: null, service: null,
  cover: null, layout: 'gallery', tags: [], visibility: 'visible', sort_order: 0, items_count: 0,
} as PortfolioAlbum)
const photo = (id: string, caption: string, inAlbum: string | null): PortfolioItem => ({
  id, caption, alt_text: null, type: 'image', video: null, album: inAlbum, visibility: 'visible', moderation_status: 'approved',
  sort_order: 0, processing_status: 'ready', size_bytes: 1, created_at: null,
  image: { thumb: { disk: 'public', path: 'x', url: `https://example.test/${id}.webp`, width: 200, height: 200, mime_type: 'image/webp' } },
} as PortfolioItem)

const wedding = album('01jalbum0000000000000000001', 'Santos wedding')
const debut = album('01jalbum0000000000000000002', 'Reyes debut')

describe('album photo picker and credits warning (UX audit 2026-12-24)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('adds a loose photo, takes one out, and moves one from another album', async () => {
    const items = [
      photo('01jphoto0000000000000000001', 'First dance', wedding.id),
      photo('01jphoto0000000000000000002', 'Cake', null),
      photo('01jphoto0000000000000000003', 'Entrance', debut.id),
    ]
    renderWithQueryClient(<AlbumPhotoPicker businessId={business} album={wedding} albums={[wedding, debut]} items={items} />)

    expect(screen.getByText('Photos in this album (1)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'First dance' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Cake' }))
    expect(portfolioApi.updatePortfolioItem).toHaveBeenLastCalledWith(business, '01jphoto0000000000000000002', { album: wedding.id })
    await userEvent.click(screen.getByRole('button', { name: 'First dance' }))
    expect(portfolioApi.updatePortfolioItem).toHaveBeenLastCalledWith(business, '01jphoto0000000000000000001', { album: null })
    await userEvent.click(screen.getByRole('button', { name: 'Entrance, in Reyes debut' }))
    expect(portfolioApi.updatePortfolioItem).toHaveBeenLastCalledWith(business, '01jphoto0000000000000000003', { album: wedding.id })
  })

  it('keeps the focus and ignores a second tap while one saves, and says why a tap was refused', async () => {
    let refuse: (reason: ApiError) => void = () => {}
    vi.mocked(portfolioApi.updatePortfolioItem).mockReturnValueOnce(new Promise((_, reject) => { refuse = reject }))
    renderWithQueryClient(<AlbumPhotoPicker businessId={business} album={wedding} albums={[wedding]} items={[photo('01jphoto0000000000000000002', 'Cake', null)]} />)
    const cake = screen.getByRole('button', { name: 'Cake' })
    await userEvent.click(cake)
    await waitFor(() => expect(cake).toHaveAttribute('aria-disabled', 'true'))
    expect(cake).toHaveFocus()
    await userEvent.click(cake)
    expect(portfolioApi.updatePortfolioItem).toHaveBeenCalledOnce()
    refuse(new ApiError({ message: 'The submitted data is invalid.', status: 422, code: 'VALIDATION_FAILED', details: { album: ['This album has room for 100 photos.'] } }))
    expect(await screen.findByText('This album has room for 100 photos.')).toBeInTheDocument()
  })

  it('does not say "none yet" while the credits load', async () => {
    renderWithQueryClient(<AlbumCreditsDialog businessId={business} album={wedding} publicItems={2} onClose={() => {}} />)
    expect(screen.getByText('Loading credits…')).toBeInTheDocument()
    expect(screen.queryByText('No one credited yet.')).not.toBeInTheDocument()
    expect(await screen.findByText('No one credited yet.')).toBeInTheDocument()
  })

  it('points to uploading when there are no photos', () => {
    renderWithQueryClient(<AlbumPhotoPicker businessId={business} album={wedding} albums={[wedding]} items={[]} />)
    expect(screen.getByText(/Upload them in “Add portfolio photos” first/)).toBeInTheDocument()
  })

  it('warns in Credits when the album has no public photo or is hidden, and not otherwise', () => {
    const { unmount } = renderWithQueryClient(<AlbumCreditsDialog businessId={business} album={wedding} publicItems={0} onClose={() => {}} />)
    expect(screen.getByRole('note')).toHaveTextContent('no public photo yet')
    unmount()

    const hidden = renderWithQueryClient(<AlbumCreditsDialog businessId={business} album={{ ...wedding, visibility: 'hidden' }} publicItems={2} onClose={() => {}} />)
    expect(screen.getByRole('note')).toHaveTextContent('This album is hidden')
    hidden.unmount()

    renderWithQueryClient(<AlbumCreditsDialog businessId={business} album={wedding} publicItems={2} onClose={() => {}} />)
    expect(screen.queryByRole('note')).toBeNull()
  })
})

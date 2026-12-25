import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as reviewApi from '@/lib/admin/review-api'
import { getBestOf } from '@/lib/public/best-of'
import { getFeed } from '@/lib/public/feed'
import { listCategories, listLocations } from '@/lib/taxonomy/public'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(), listLocations: vi.fn() }))
vi.mock('@/lib/public/feed', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/feed')>()), getFeed: vi.fn() }))
vi.mock('@/lib/admin/review-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/review-api')>()),
  listSuppliers: vi.fn(), getSupplierReview: vi.fn(), setCurated: vi.fn(), moderatePhoto: vi.fn(),
}))

const feedMock = vi.mocked(getFeed)
const bestOfMock = vi.mocked(getBestOf)
const review = vi.mocked(reviewApi)
const photo = (id: string, name: string, alt: string) => ({
  id, caption: 'Garden wedding', alt_text: alt,
  image: { url: `https://cdn.example.test/${id}.webp`, width: 800, height: 600, large_url: `https://cdn.example.test/${id}-l.webp` },
  appreciations: 0, views: 0, appreciated: false,
  supplier: { slug: 'lens-studio', name, logo_url: null, category: { slug: 'photography', name: 'Photography' } },
})
const latest = photo('01jfeed000000000000000001', 'Lens Studio', 'Couple under trees')
const pick = photo('01jpick000000000000000001', 'Bloom Florals', 'Table flowers')
const page = (data: ReturnType<typeof photo>[]) => ({ data, meta: { next_cursor: null, per_page: 24 } })

describe('Best of foreventsPh on Home', () => {
  beforeEach(() => {
    vi.mocked(authApi.fetchMe).mockReset().mockResolvedValue(null)
    vi.mocked(listCategories).mockReset().mockResolvedValue([])
    vi.mocked(listLocations).mockReset().mockResolvedValue([])
    feedMock.mockReset().mockResolvedValue(page([latest]))
    bestOfMock.mockReset().mockResolvedValue(page([]))
  })

  it('is hidden when there are no picks', async () => {
    renderRoute('/')
    expect(await screen.findByRole('img', { name: 'Couple under trees' })).toBeInTheDocument()
    await waitFor(() => expect(bestOfMock).toHaveBeenCalledWith(null, 12))
    expect(screen.queryByRole('heading', { name: 'Best of foreventsPh' })).toBeNull()
    expect(screen.queryByText(/featured/i)).toBeNull()
  })

  it('shows real picks above the Work grid and opens them in the photo viewer', async () => {
    const user = userEvent.setup()
    bestOfMock.mockResolvedValue(page([pick]))
    renderRoute('/')
    const row = (await screen.findByRole('heading', { name: 'Best of foreventsPh' })).closest('section')!
    expect(await within(row).findByRole('img', { name: 'Table flowers' })).toBeInTheDocument()
    expect(within(row).queryByRole('img', { name: 'Couple under trees' })).toBeNull()
    await user.click(within(row).getByRole('img', { name: 'Table flowers' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it.each(['/?q=flowers', '/?category=photography', '/?location=kabankalan-city'])('is not shown on %s', async (path) => {
    bestOfMock.mockResolvedValue(page([pick]))
    renderRoute(path)
    expect(await screen.findByRole('img', { name: 'Couple under trees' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Best of foreventsPh' })).toBeNull()
    expect(bestOfMock).not.toHaveBeenCalled()
  })
})

describe('admin Best of picks', () => {
  const supplier = {
    id: '01jsupp000000000000000001', name: 'Lens Studio', slug: 'lens-studio', status: 'published', status_reason: null, missing_for_visibility: [],
    verification_status: 'unverified', completeness_score: 90, base_location: null, categories: [], service_count: 0,
    package_count: 0, portfolio_count: 2, submitted_at: null, published_at: null,
  }
  const detail = (curated: boolean): reviewApi.SupplierReviewDetail => ({
    ...supplier, description: null, tagline: null, address_line: null, public_email: null, public_phone: null, website_url: null,
    facebook_url: null, instagram_url: null, tiktok_url: null, event_types: [], services: [], packages: [], service_areas: [], members: [], badges: [], shared_contacts: [],
    portfolio: [
      { id: '01jpick000000000000000001', thumb_url: null, caption: 'Public photo', alt_text: null, visibility: 'visible', moderation_status: 'approved', type: 'image', processing_status: 'ready', variants: {}, publicly_visible: true, curated },
      { id: '01jpick000000000000000002', thumb_url: null, caption: 'Hidden photo', alt_text: null, visibility: 'hidden', moderation_status: 'approved', type: 'image', processing_status: 'ready', variants: {}, publicly_visible: false, curated: false },
    ],
  })

  beforeEach(() => {
    dismissToast()
    render(<Toaster />)
    vi.mocked(authApi.fetchMe).mockReset().mockResolvedValue(createMe({ roles: ['admin'], suppliers: [], email_verified: true }))
    review.listSuppliers.mockReset().mockResolvedValue({ data: [supplier], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    review.setCurated.mockReset().mockResolvedValue({ id: '01jpick000000000000000001', curated: true })
    bestOfMock.mockReset()
  })

  it('toggles a pick only on publicly visible photos in Publication review', async () => {
    const user = userEvent.setup()
    review.getSupplierReview.mockReset().mockResolvedValueOnce(detail(false)).mockResolvedValue(detail(true))
    renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Inspect profile' }))
    const add = await screen.findByRole('button', { name: 'Add to Best of' })
    expect(screen.getAllByRole('button', { name: /Best of/ })).toHaveLength(1)
    await user.click(add)
    expect(review.setCurated).toHaveBeenCalledWith('01jpick000000000000000001', true)
    expect(await screen.findByRole('button', { name: 'In Best of' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('removes a photo with a reason, then offers to restore it', async () => {
    const user = userEvent.setup()
    const removed = detail(false)
    Object.assign(removed.portfolio[0], { moderation_status: 'removed', publicly_visible: false })
    review.getSupplierReview.mockReset().mockResolvedValueOnce(detail(false)).mockResolvedValue(removed)
    review.moderatePhoto.mockResolvedValue({ id: '01jpick000000000000000001', moderation_status: 'removed' })
    renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Inspect profile' }))
    await user.click(await screen.findByRole('button', { name: 'Remove Public photo' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove item' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Not their own work.')
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))
    expect(review.moderatePhoto).toHaveBeenCalledWith('01jpick000000000000000001', 'remove', 'Not their own work.')
    expect(await screen.findByRole('button', { name: 'Restore Public photo' })).toBeInTheDocument()
  })

  it('lists current picks and removes one', async () => {
    const user = userEvent.setup()
    bestOfMock.mockResolvedValue(page([pick]))
    renderRoute('/admin/best-of')
    expect(await screen.findByRole('img', { name: 'Table flowers' })).toBeInTheDocument()
    expect(bestOfMock).toHaveBeenCalledWith(null, 48)
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(review.setCurated).toHaveBeenCalledWith('01jpick000000000000000001', false)
    // One click takes it out, so one click brings it back.
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(review.setCurated).toHaveBeenLastCalledWith('01jpick000000000000000001', true)
  })
})

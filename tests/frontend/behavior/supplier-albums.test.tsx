import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn() }
})
vi.mock('@/lib/public/appreciations', () => ({ rememberAppreciation: vi.fn(), takePendingAppreciation: vi.fn(() => null), setAppreciated: vi.fn(async () => {}), recordView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/supplier-activity', () => ({ recordProfileView: vi.fn(async () => {}) }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})

const albumId = '01jalbum0000000000000000001'
const photo = (id: string, caption: string, album: boolean) => ({
  id, caption, alt_text: caption, image_url: `https://example.test/${id}.webp`, width: 800, height: 600,
  album: album ? { id: albumId, title: 'Santos wedding' } : null,
})
const supplier = discovery.supplierSchema.parse({
  slug: 'bloom-studio',
  name: 'Bloom Studio',
  portfolio: [
    photo('01jphoto0000000000000000001', 'First dance', true),
    photo('01jphoto0000000000000000002', 'Cake cutting', true),
    photo('01jphoto0000000000000000003', 'Studio portrait', false),
    {
      id: '01jvideo0000000000000000001', type: 'video_link', caption: 'Same-day edit', alt_text: null, image_url: null,
      video: { provider: 'youtube', embed_url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' },
    },
  ],
  albums: [{
    id: albumId, title: 'Santos wedding', description: null, event_type: { slug: 'wedding', name: 'Wedding' }, location: 'City of Kabankalan',
    event_month: '2026-11', category: null, cover: { url: 'https://example.test/01jphoto0000000000000000002.webp', srcset: null },
    items: ['01jphoto0000000000000000001', '01jphoto0000000000000000002'], count: 2,
  }],
  contact: {},
})

describe('public profile albums and video links (WP-2.10)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(supplier)
  })

  it('shows album cards first, then loose work with a video placeholder tile', async () => {
    renderRoute('/suppliers/bloom-studio')

    const albums = await screen.findByRole('list', { name: 'Albums' })
    const card = within(albums).getByRole('button', { name: /Santos wedding/ })
    expect(card).toHaveTextContent('Wedding · November 2026 · 2 items')
    expect(card.querySelector('img')).toHaveAttribute('src', 'https://example.test/01jphoto0000000000000000002.webp')
    expect(screen.getByRole('heading', { name: 'More work' })).toBeInTheDocument()
    // Album photos are not repeated as loose work.
    expect(screen.queryByRole('img', { name: 'First dance' })).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Studio portrait' })).toBeInTheDocument()
    // The video tile never loads a third-party thumbnail or frame before it is opened.
    expect(screen.getByRole('button', { name: 'Play video: Same-day edit' }).querySelector('img')).toBeNull()
    expect(document.querySelector('iframe')).toBeNull()
  })

  const openGallery = async (user: ReturnType<typeof userEvent.setup>) => {
    renderRoute('/suppliers/bloom-studio')
    const card = within(await screen.findByRole('list', { name: 'Albums' })).getByRole('button', { name: /Santos wedding/ })
    await user.click(card)
    return { card, gallery: await screen.findByRole('dialog', { name: 'All photos in Santos wedding' }) }
  }

  it('opens an album as a page of all its photos, and a photo in the viewer above it', async () => {
    const user = userEvent.setup()
    const { card, gallery } = await openGallery(user)

    expect(within(gallery).getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['First dance', 'Cake cutting'])
    expect(within(gallery).getByText(/Bloom Studio · 2 items/)).toBeInTheDocument()
    expect(document.body.style.overflow).toBe('hidden')

    const tile = within(gallery).getByRole('button', { name: 'Cake cutting' })
    await user.click(tile)
    const viewer = await screen.findByRole('dialog', { name: 'Santos wedding by Bloom Studio' })
    expect(within(viewer).getByRole('img', { name: 'Cake cutting' })).toBeInTheDocument()
    // Two album items only: next wraps back to the first, never to loose work.
    await user.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    expect(within(viewer).getByRole('img', { name: 'First dance' })).toBeInTheDocument()

    // Escape goes back one layer at a time, and the page behind stays still until the last one.
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Santos wedding by Bloom Studio' })).not.toBeInTheDocument()
    expect(tile).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(card).toHaveFocus()
    expect(document.body.style.overflow).toBe('')
  })

  it('the Back button closes the photo first, then the album', async () => {
    const user = userEvent.setup()
    const { gallery } = await openGallery(user)
    await user.click(within(gallery).getByRole('button', { name: 'First dance' }))
    await screen.findByRole('dialog', { name: 'Santos wedding by Bloom Studio' })

    act(() => window.history.back())
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Santos wedding by Bloom Studio' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'All photos in Santos wedding' })).toBeInTheDocument()
    act(() => window.history.back())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('list', { name: 'Albums' })).toBeInTheDocument()
  })

  it.each([
    ['one photo', { items: ['01jphoto0000000000000000001'], count: 1 }],
    ['before and after photos', { layout: 'pairs' as const }],
  ])('opens an album with %s in the viewer at once', async (_name, changes) => {
    const user = userEvent.setup()
    vi.mocked(discovery.getSupplier).mockResolvedValue({ ...supplier, albums: [{ ...supplier.albums[0], ...changes }] })
    renderRoute('/suppliers/bloom-studio')
    const card = within(await screen.findByRole('list', { name: 'Albums' })).getByRole('button', { name: /Santos wedding/ })
    await user.click(card)
    expect(await screen.findByRole('dialog', { name: 'Santos wedding by Bloom Studio' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(card).toHaveFocus()
  })

  it('plays a video in a lazy, titled embed only when opened', async () => {
    const user = userEvent.setup()
    renderRoute('/suppliers/bloom-studio')

    await user.click(await screen.findByRole('button', { name: 'Play video: Same-day edit' }))
    const viewer = await screen.findByRole('dialog', { name: 'Video by Bloom Studio' })
    const frame = viewer.querySelector('iframe')
    expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
    expect(frame).toHaveAttribute('loading', 'lazy')
    expect(frame).toHaveAttribute('title', 'Video: Same-day edit')
    // Previous goes to the loose photo, which replaces the embed.
    await user.click(within(viewer).getByRole('button', { name: 'Previous photo' }))
    expect(within(viewer).getByRole('img', { name: 'Studio portrait' })).toBeInTheDocument()
    expect(viewer.querySelector('iframe')).toBeNull()
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import * as feed from '@/lib/public/feed'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn(), listSuppliers: vi.fn() }
})
vi.mock('@/lib/public/favorites', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/favorites')>()
  return { ...actual, listFavorites: vi.fn(async () => []), saveFavorite: vi.fn(async () => {}), removeFavorite: vi.fn() }
})
vi.mock('@/lib/public/feed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/feed')>()
  return { ...actual, getFeed: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const photo = (id: string, slug: string, name: string, alt: string) => ({
  id,
  caption: null,
  alt_text: alt,
  image: { url: `https://example.test/${id}.webp`, width: 800, height: 600, large_url: `https://example.test/${id}-l.webp` },
  supplier: { slug, name, category: { slug: 'photography', name: 'Photography' } },
})
const bloom = discovery.supplierSchema.parse({ slug: 'bloom-studio', name: 'Bloom Studio', contact: { messenger_url: 'https://m.me/bloom' } })
const clipboardWriteText = vi.fn().mockResolvedValue(undefined)

describe('Home feed photo viewer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    vi.mocked(discovery.getSupplier).mockResolvedValue(bloom)
    vi.mocked(feed.getFeed).mockImplementation(async (_category, _cursor, options) =>
      options?.excludeSupplier
        ? { data: [], meta: { next_cursor: null, per_page: 12 } }
        : {
            data: [photo('01jfeed000000000000000001', 'bloom-studio', 'Bloom Studio', 'Garden wedding'), photo('01jfeed000000000000000002', 'lens-co', 'Lens Co', 'Church baptism')],
            meta: { next_cursor: null, per_page: 24 },
          },
    )
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboardWriteText } })
  })

  async function openFirst() {
    const view = renderRoute('/')
    await userEvent.click(await screen.findByRole('img', { name: 'Garden wedding' }))
    const viewer = await screen.findByRole('dialog', { name: 'Photo by Bloom Studio' })
    return { ...view, viewer }
  }

  it('opens on Home without leaving the page', async () => {
    const { router, viewer } = await openFirst()
    expect(router.state.location.pathname).toBe('/')
    expect(within(viewer).getByRole('link', { name: 'Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio')
  })

  it('has More Like This and Copy link on top, and Message, Save, Share on the side', async () => {
    const { viewer } = await openFirst()
    const top = within(viewer).getByRole('toolbar', { name: 'Photo actions' })
    expect(within(top).getByRole('button', { name: 'More Like This' })).toBeInTheDocument()
    expect(within(top).getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    const side = within(viewer).getByRole('toolbar', { name: 'Supplier actions' })
    expect(await within(side).findByRole('button', { name: 'Message' })).toBeInTheDocument()
    expect(within(side).getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(within(side).getByRole('button', { name: 'Share' })).toBeInTheDocument()
  })

  it('Message opens the inquiry form for that supplier', async () => {
    const { viewer } = await openFirst()
    await userEvent.click(await within(viewer).findByRole('button', { name: 'Message' }))
    expect(await screen.findByRole('heading', { name: 'Message Bloom Studio' })).toBeInTheDocument()
  })

  it('Copy link copies the photo permalink', async () => {
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Copy link' }))
    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalledWith(`${window.location.origin}/suppliers/bloom-studio#photo-01jfeed000000000000000001`))
    expect(await within(viewer).findByText('Link copied')).toBeInTheDocument()
  })

  it('Next moves to the next feed photo and its supplier', async () => {
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    expect(await screen.findByRole('dialog', { name: 'Photo by Lens Co' })).toBeInTheDocument()
  })

  it('locks page scroll while open and the round Close button closes it', async () => {
    const { viewer } = await openFirst()
    expect(document.body.style.overflow).toBe('hidden')
    await userEvent.click(within(viewer).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: /Photo by/ })).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('photo actions sit on the photo', async () => {
    const { viewer } = await openFirst()
    const stage = within(viewer).getByRole('img', { name: 'Garden wedding' }).parentElement as HTMLElement
    expect(within(stage).getByRole('toolbar', { name: 'Photo actions' })).toBeInTheDocument()
  })

  it('Escape closes the viewer', async () => {
    await openFirst()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: /Photo by/ })).toBeNull()
  })
})

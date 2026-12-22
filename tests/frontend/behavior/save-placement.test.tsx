import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import * as favoritesApi from '@/lib/public/favorites'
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
  return { ...actual, listFavorites: vi.fn(), saveFavorite: vi.fn(), removeFavorite: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/public/feed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/feed')>()
  return { ...actual, getFeed: vi.fn(async () => ({ data: [], meta: { next_cursor: null, per_page: 12 } })) }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const supplier = discovery.supplierSchema.parse({
  slug: 'bloom-studio',
  name: 'Bloom Studio',
  categories: [{ slug: 'photography', name: 'Photography' }],
  portfolio: [{ id: '01jfake0000000000000000099', caption: 'Garden', alt_text: 'Garden', image_url: 'https://example.test/a.webp' }],
  contact: { messenger_url: 'https://m.me/bloom' },
}) as PublicSupplier

const auth = vi.mocked(authApi)
const favs = vi.mocked(favoritesApi)
const disc = vi.mocked(discovery)

describe('Save placement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.fetchMe.mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    disc.getSupplier.mockResolvedValue(supplier)
    disc.listSuppliers.mockResolvedValue({ data: [supplier], meta: { current_page: 1, last_page: 1, per_page: 12, total: 1 } } as never)
    favs.listFavorites.mockResolvedValue([])
    favs.saveFavorite.mockResolvedValue()
  })

  it('profile shows a Save button under Message supplier', async () => {
    renderRoute('/suppliers/bloom-studio')
    const message = await screen.findByRole('button', { name: 'Message supplier' })
    const save = await screen.findByRole('button', { name: 'Save' })
    expect(message.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('profile work tiles show the caption and supplier name as hover details', async () => {
    renderRoute('/suppliers/bloom-studio')
    const tile = await screen.findByRole('button', { name: 'Garden' })
    const details = tile.querySelector('[data-hover-details]') as HTMLElement
    expect(details).not.toBeNull()
    expect(within(details).getByText('Garden')).toBeInTheDocument()
    expect(within(details).getByText('Bloom Studio')).toBeInTheDocument()
  })

  it('photo viewer shows Save', async () => {
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Garden' }))
    const viewer = await screen.findByRole('dialog', { name: 'Photo by Bloom Studio' })
    expect(within(viewer).getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('viewer More Like This opens the similar-work strip', async () => {
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Garden' }))
    const viewer = await screen.findByRole('dialog', { name: 'Photo by Bloom Studio' })
    const toggle = within(viewer).getByRole('button', { name: 'More Like This' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(await within(viewer).findByRole('region', { name: 'More Like This' })).toBeInTheDocument()
  })

  it('opening a similar photo closes the viewer on the other profile', async () => {
    vi.mocked(feed.getFeed).mockResolvedValue({
      data: [{ id: '01jfake00000000000000000a1', caption: 'Hall', alt_text: 'Hall', image: { url: 'https://example.test/h.webp', width: 800, height: 600, large_url: 'https://example.test/h-l.webp' }, appreciations: 0, views: 0, appreciated: false, supplier: { slug: 'other-studio', name: 'Other Studio', logo_url: null, category: null } }],
      meta: { next_cursor: null, per_page: 12 },
    })
    disc.getSupplier.mockImplementation(async (slug) => (slug === 'other-studio' ? { ...supplier, slug: 'other-studio', name: 'Other Studio', portfolio: [] } : supplier))
    const { router } = renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Garden' }))
    await userEvent.click(await screen.findByRole('button', { name: 'More Like This' }))
    await userEvent.click(await screen.findByRole('link', { name: /Hall by Other Studio/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/suppliers/other-studio'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Other Studio' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /Photo by/ })).toBeNull()
  })

  it('viewer hides More Like This when the supplier has no category', async () => {
    disc.getSupplier.mockResolvedValue({ ...supplier, categories: [] })
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Garden' }))
    const viewer = await screen.findByRole('dialog', { name: 'Photo by Bloom Studio' })
    expect(within(viewer).queryByRole('button', { name: 'More Like This' })).toBeNull()
  })

  it('supplier cards have no Save button (saving happens in the profile and the viewer)', async () => {
    renderRoute('/?view=suppliers')
    await screen.findByRole('link', { name: /Bloom Studio/ })
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })

  it('saves after sign-in when save=1', async () => {
    const { router } = renderRoute('/suppliers/bloom-studio?save=1')
    await waitFor(() => expect(favs.saveFavorite).toHaveBeenCalledTimes(1))
    expect(favs.saveFavorite).toHaveBeenCalledWith('bloom-studio')
    await waitFor(() => expect(router.state.location.search).toBe(''))
  })
})

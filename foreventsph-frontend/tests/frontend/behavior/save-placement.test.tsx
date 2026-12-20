import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import * as favoritesApi from '@/lib/public/favorites'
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

  it('photo viewer shows Save', async () => {
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Garden' }))
    const viewer = await screen.findByRole('dialog', { name: 'Portfolio image viewer' })
    expect(within(viewer).getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('supplier card has a Save icon button outside the link', async () => {
    renderRoute('/explore')
    const link = await screen.findByRole('link', { name: /Bloom Studio/ })
    const save = await screen.findByRole('button', { name: 'Save' })
    expect(link.contains(save)).toBe(false)
  })

  it('saves after sign-in when save=1', async () => {
    const { router } = renderRoute('/suppliers/bloom-studio?save=1')
    await waitFor(() => expect(favs.saveFavorite).toHaveBeenCalledTimes(1))
    expect(favs.saveFavorite).toHaveBeenCalledWith('bloom-studio')
    await waitFor(() => expect(router.state.location.search).toBe(''))
  })
})

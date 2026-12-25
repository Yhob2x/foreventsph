import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import * as favoritesApi from '@/lib/public/favorites'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/favorites', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/favorites')>()
  return { ...actual, listFavorites: vi.fn(), saveFavorite: vi.fn(), removeFavorite: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), getSupplier: vi.fn() }))
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const auth = vi.mocked(authApi)
const favs = vi.mocked(favoritesApi)
const bloom = discovery.supplierSchema.parse({ slug: 'bloom-studio', name: 'Bloom Studio' })

describe('Saved suppliers page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.fetchMe.mockResolvedValue(createMe({ name: 'Bea', roles: ['customer'], suppliers: [] }))
    favs.removeFavorite.mockResolvedValue()
  })

  it('saved page lists available suppliers as cards', async () => {
    favs.listFavorites.mockResolvedValue([{ slug: 'bloom-studio', saved_at: null, available: true, supplier: bloom }])
    renderRoute('/account/saved')
    expect(await screen.findByRole('heading', { level: 1, name: 'Saved' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Bloom Studio' })).toBeInTheDocument()
  })

  it('unavailable supplier shows No longer available without name and can be removed', async () => {
    favs.listFavorites.mockResolvedValue([{ slug: 'gone-studio', saved_at: null, available: false }])
    renderRoute('/account/saved')
    expect(await screen.findByText('No longer available')).toBeInTheDocument()
    expect(screen.queryByText('Gone Studio')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(favs.removeFavorite).toHaveBeenCalledWith('gone-studio'))
  })

  it('says so when a removal fails, and the entry comes back', async () => {
    favs.listFavorites.mockResolvedValue([{ slug: 'gone-studio', saved_at: null, available: false }])
    favs.removeFavorite.mockRejectedValue(new ApiError({ message: 'Server trouble.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/account/saved')
    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('Not removed. Try again.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Remove' })).toBeInTheDocument()
  })

  it('a failed load offers Try again instead of claiming nothing is saved', async () => {
    favs.listFavorites.mockRejectedValue(new ApiError({ message: 'Server trouble.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/account/saved')
    const retry = await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 })
    expect(screen.queryByText("You haven't saved any suppliers yet.")).toBeNull()
    favs.listFavorites.mockResolvedValue([{ slug: 'bloom-studio', saved_at: null, available: true, supplier: bloom }])
    await userEvent.click(retry)
    expect(await screen.findByRole('heading', { name: 'Bloom Studio' })).toBeInTheDocument()
  })

  it('empty state links to Explore', async () => {
    favs.listFavorites.mockResolvedValue([])
    renderRoute('/account/saved')
    const empty = (await screen.findByText("You haven't saved any suppliers yet.")).parentElement as HTMLElement
    expect(within(empty).getByRole('link', { name: 'Explore suppliers' })).toHaveAttribute('href', '/?view=suppliers')
  })

  it('compares saved suppliers side by side, with their packages and prices, and without a plan (WP-8.4)', async () => {
    const saved = ['Bloom Studio', 'Lens Co', 'Third', 'Fourth', 'Fifth'].map((name) => discovery.supplierSchema.parse({ slug: name.toLowerCase().replace(' ', '-'), name, min_package_price: name === 'Lens Co' ? '12000.00' : null }))
    favs.listFavorites.mockResolvedValue([...saved.map((supplier) => ({ slug: supplier.slug, saved_at: null, available: true as const, supplier })), { slug: 'gone', saved_at: null, available: false }])
    vi.mocked(discovery.getSupplier).mockImplementation(async (slug) => {
      if (slug === 'third') throw new ApiError({ message: 'Server trouble.', status: 500, code: 'SERVER_ERROR' })
      return discovery.supplierSchema.parse({ slug, name: slug, ...(slug === 'lens-co'
        ? { packages: [5, 3, 1, 2, 4].map((n) => ({ name: `Set ${n}`, price_type: 'fixed', price_from: `${n}2000.00`, max_guests: 100 })) }
        : { services: [{ name: 'Styling', price_from: '5000.00', price_unit: 'per_event' }] }) })
    })
    renderRoute('/account/saved')
    expect(await screen.findByText('Tick "Compare" on 2 to 4 suppliers to see them side by side.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Bloom Studio' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Lens Co' }))
    const table = await screen.findByRole('table')
    expect(await within(table).findByText('Set 1')).toBeInTheDocument()
    expect(table).toHaveTextContent('₱12,000')
    expect(table).toHaveTextContent('And 1 more on the profile.')
    expect(table).not.toHaveTextContent('Set 5')
    expect(table).toHaveTextContent('StylingFrom ₱5,000 per event') // no packages: the services
    expect(screen.getByRole('button', { name: 'See 2 side by side' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Third' }))
    expect(await within(table).findByRole('button', { name: 'Could not load. Try again' }, { timeout: 4000 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Fourth' }))
    expect(screen.getByRole('checkbox', { name: 'Compare Fifth' })).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Lens Co' }))
    expect(within(screen.getByRole('table')).queryByText('Lens Co')).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Compare Fifth' })).toBeEnabled()
  })

  it('opens the comparison named in the address, without suppliers that are gone', async () => {
    favs.listFavorites.mockResolvedValue([bloom, { ...bloom, slug: 'lens-co', name: 'Lens Co' }].map((supplier) => ({ slug: supplier.slug, saved_at: null, available: true as const, supplier })))
    vi.mocked(discovery.getSupplier).mockResolvedValue(bloom)
    renderRoute('/account/saved?compare=bloom-studio,lens-co,gone')
    expect(within(await screen.findByRole('table')).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Bloom Studio', 'Lens Co'])
  })

  it('avatar menu has Saved', async () => {
    favs.listFavorites.mockResolvedValue([])
    renderRoute('/account/saved')
    const button = await screen.findByLabelText('Account menu')
    await userEvent.click(button)
    expect(within(button.parentElement!).getByRole('link', { name: 'Saved' })).toHaveAttribute('href', '/account/saved')
  })

  // Guests are sent to sign-in by the server (tests/Feature/PageRoutesTest.php).
})

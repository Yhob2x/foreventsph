import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as discovery from '@/lib/public/discovery'
import * as feed from '@/lib/public/feed'
import * as searchApi from '@/lib/public/search'
import { recentSearches, rememberResults, rememberSearch, searchTokenFor } from '@/lib/public/search-session'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(async () => null) }))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), listSuppliers: vi.fn() }))
vi.mock('@/lib/public/feed', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/feed')>()), getFeed: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []), listEventTypes: vi.fn(async () => []),
}))

const bloom = { slug: 'bloom-studio', name: 'Bloom Studio', tagline: null, verification_status: 'verified', public_portfolio_count: 1, categories: [], base_location: null, service_areas: [], event_types: [], services: [], packages: [], portfolio: [], appreciations: 0, saves: 0, views: 0, preview_photos: [], contact: {} }
const info: discovery.SearchInfo = { id: '01jsearch0000000000000000a', query: 'photograpy', used: 'photography', corrected: true, suggestion: null, total: 1, related_categories: [{ slug: 'videography', name: 'Videography' }], related_searches: ['prenup'] }
type SupplierPage = Awaited<ReturnType<typeof discovery.listSuppliers>>
const suppliers = (list: unknown[], search?: discovery.SearchInfo) =>
  vi.mocked(discovery.listSuppliers).mockResolvedValue({ data: list, meta: { current_page: 1, last_page: 1, per_page: 12, total: list.length, search } } as unknown as SupplierPage)
const suggest = (found: Partial<searchApi.SearchSuggestions>) =>
  vi.mocked(searchApi.getSuggestions).mockResolvedValue({ terms: [], categories: [], suppliers: [], popular: [], ...found })
const box = () => screen.findByRole('combobox', { name: 'Search work and suppliers' })
const address = (router: { state: { location: { search: string } } }) => Object.fromEntries(new URLSearchParams(router.state.location.search))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  suppliers([bloom], info)
  suggest({})
  vi.mocked(feed.getFeed).mockResolvedValue({ data: [], meta: { next_cursor: null, per_page: 24 } })
})

describe('Search results say how the words were read (WP-9.8)', () => {
  it('names the corrected spelling and offers the typed one, with the filters kept', async () => {
    const { router } = renderRoute('/?view=suppliers&q=photograpy&location=kabankalan-city')
    expect(await screen.findByText('Showing results for')).toHaveTextContent('Showing results for photography')
    await userEvent.click(screen.getByRole('link', { name: 'photograpy' }))
    expect(address(router)).toEqual({ view: 'suppliers', q: 'photograpy', exact: '1', location: 'kabankalan-city' })
    await waitFor(() => expect(discovery.listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'photograpy', exact: '1', location: 'kabankalan-city' })))
  })

  it('asks about an uncertain spelling, and new words end "as typed"', async () => {
    suppliers([bloom], { ...info, query: 'photgrafo', used: 'photgrafo', corrected: false, suggestion: 'photographer' })
    const { router } = renderRoute('/?view=suppliers&q=photgrafo&exact=1')
    await userEvent.click(await screen.findByRole('link', { name: 'photographer' }))
    expect(address(router)).toEqual({ view: 'suppliers', q: 'photographer' })
    expect(screen.queryByText('Showing results for')).not.toBeInTheDocument()
  })

  it('shows the search as a chip and leads on to related searches and categories', async () => {
    const { router } = renderRoute('/?view=suppliers&q=photography&verified=1')
    expect(within(await screen.findByRole('navigation', { name: 'Related searches' })).getByRole('link', { name: 'prenup' })).toHaveAttribute('href', '/?view=suppliers&q=prenup&verified=1')
    expect(within(screen.getByRole('navigation', { name: 'Explore related categories' })).getByRole('link', { name: 'Videography' })).toHaveAttribute('href', '/?view=suppliers&verified=1&category=videography')
    await userEvent.click(screen.getByRole('button', { name: 'Remove search: photography' }))
    expect(address(router)).toEqual({ view: 'suppliers', verified: '1' })
  })

  it('without results it says so first, then offers real suppliers from the same search elsewhere', async () => {
    suppliers([], { ...info, corrected: false, total: 0 })
    vi.mocked(searchApi.getAlternatives).mockResolvedValue({ relaxed: 'location', query: { q: 'photography', verified: '1' }, total: 3, suppliers: [bloom], related_categories: [{ slug: 'videography', name: 'Videography' }] } as unknown as searchApi.SearchAlternatives)
    renderRoute('/?view=suppliers&q=photography&location=ilog&verified=1')
    expect(await screen.findByRole('heading', { name: 'No suppliers found' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'The same search in other places' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all 3 suppliers' })).toHaveAttribute('href', '/?view=suppliers&q=photography&verified=1')
    expect(searchApi.getAlternatives).toHaveBeenCalledWith(expect.objectContaining({ q: 'photography', location: 'ilog', verified: '1' }))
  })

  const matching = (total: number) => vi.mocked(searchApi.getAlternatives).mockResolvedValue({ relaxed: 'photos', query: {}, total, suppliers: [bloom], related_categories: [] } as unknown as searchApi.SearchAlternatives)

  it('shows the suppliers behind a Work tab without photos (WP-9.58)', async () => {
    matching(6)
    renderRoute('/?category=catering')
    expect(await screen.findByRole('heading', { name: 'No photos here yet, but 6 suppliers are listed' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Bloom Studio/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all 6 suppliers' })).toHaveAttribute('href', '/?category=catering&view=suppliers')
    expect(screen.queryByText('No published work here yet.')).not.toBeInTheDocument()
    expect(searchApi.getAlternatives).toHaveBeenCalledWith(expect.objectContaining({ category: 'catering' }))
  })

  it('does not say "no work matches" when a supplier does (WP-9.58)', async () => {
    matching(1)
    renderRoute('/?q=photography')
    expect(await screen.findByRole('heading', { name: 'No photos match, but 1 supplier does' })).toBeInTheDocument()
    expect(screen.queryByText('No work matches your search.')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /See all/ })).not.toBeInTheDocument()
  })

  it('still offers a way out when the alternatives fail', async () => {
    suppliers([])
    vi.mocked(searchApi.getAlternatives).mockRejectedValue(new ApiError({ message: 'Server error', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/?view=suppliers&q=zzzz')
    expect(await screen.findByRole('link', { name: 'Clear search and filters' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Looking for other suppliers…')).not.toBeInTheDocument())
  })
})

describe('Suggestions while typing (WP-9.8)', () => {
  it('asks once per pause, and the arrow keys choose', async () => {
    suggest({ terms: ['photography'], suppliers: [{ slug: 'photo-house', name: 'Photo House', category: 'Photography', location: 'Kabankalan City', logo_url: null }] })
    const { router } = renderRoute('/')
    const input = await box()
    await userEvent.type(input, 'photogr')
    await waitFor(() => expect(vi.mocked(searchApi.getSuggestions).mock.calls.map(([q]) => q)).toEqual(['', 'photogr']))
    expect(await screen.findByRole('option', { name: 'photography' })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'photography' }).id)
    await userEvent.keyboard('{Enter}')
    expect(address(router)).toEqual({ q: 'photography' })
    expect(recentSearches()).toEqual(['photography'])
  })

  it('opens a suggested supplier; Escape closes the list and keeps the text', async () => {
    suggest({ suppliers: [{ slug: 'photo-house', name: 'Photo House', category: 'Photography', location: 'Kabankalan City', logo_url: null }] })
    const { router } = renderRoute('/')
    const input = await box()
    await userEvent.type(input, 'photo')
    // Picture (or first letter), name, business type and place (owner request 2026-12-31).
    const row = await screen.findByRole('option', { name: /Photo House/ })
    // The place is in the row twice: beside the type on phones, at the right on wider screens; CSS shows one.
    expect(row).toHaveTextContent('PPhoto HousePhotography · Kabankalan CityKabankalan City')
    expect(row.querySelector('img')).toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input).toHaveValue('photo')
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.click(await screen.findByRole('option', { name: /Photo House/ }))
    expect(router.state.location.pathname).toBe('/suppliers/photo-house')
  })

  it('shows the picture of a supplier, and only what is known about it', async () => {
    suggest({ suppliers: [{ slug: 'photo-house', name: 'Photo House', category: null, location: null, logo_url: '/storage/logo.webp' }] })
    renderRoute('/')
    await userEvent.type(await box(), 'photo')
    const row = await screen.findByRole('option', { name: 'Photo House' })
    expect(row.querySelector('img')).toHaveAttribute('src', '/storage/logo.webp')
    expect(row).toHaveTextContent(/^Photo House$/)
  })

  it('keeps a supplier opened from the suggestions among the recent searches', async () => {
    const photoHouse = { slug: 'photo-house', name: 'Photo House', category: 'Photography', location: null, logo_url: null }
    suggest({ suppliers: [photoHouse] })
    rememberSearch('lights')
    const first = renderRoute('/')
    await userEvent.type(await box(), 'photo')
    await userEvent.click(await screen.findByRole('option', { name: /Photo House/ }))
    expect(recentSearches()).toEqual([photoHouse, 'lights'])
    first.unmount()

    suggest({})
    const { router } = renderRoute('/')
    await userEvent.click(await box())
    await userEvent.click(within(await screen.findByRole('group', { name: 'Recent searches' })).getByRole('option', { name: /Photo House/ }))
    expect(router.state.location.pathname).toBe('/suppliers/photo-house')
    expect(recentSearches()).toEqual([photoHouse, 'lights'])
  })

  it('remembers the right spelling of a misspelled search, once', async () => {
    rememberSearch('photography')
    rememberSearch('lights')
    renderRoute('/?view=suppliers')
    await userEvent.type(await box(), 'photograpy{Enter}')
    await waitFor(() => expect(recentSearches()).toEqual(['photography', 'lights']))
  })

  it('remembers the suggested spelling once it is chosen', async () => {
    suppliers([bloom], { ...info, query: 'photgrafo', used: 'photgrafo', corrected: false, suggestion: 'photographer' })
    renderRoute('/?view=suppliers')
    await userEvent.type(await box(), 'photgrafo{Enter}')
    await userEvent.click(await screen.findByRole('link', { name: 'photographer' }))
    expect(recentSearches()).toEqual(['photographer'])
  })

  it('searches the typed words when suggestions never arrive', async () => {
    vi.mocked(searchApi.getSuggestions).mockReturnValue(new Promise(() => {}))
    const { router } = renderRoute('/?location=kabankalan-city')
    await userEvent.type(await box(), 'lechon{Enter}')
    expect(address(router)).toEqual({ location: 'kabankalan-city', q: 'lechon' })
  })

  it('an empty box offers recent and popular searches, and recent ones can be cleared', async () => {
    rememberSearch('lights')
    suggest({ popular: ['catering', 'lights'] })
    renderRoute('/')
    await userEvent.click(await box())
    expect(await screen.findByRole('option', { name: 'catering' })).toBeInTheDocument()
    expect(screen.getAllByRole('option', { name: 'lights' })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Clear recent searches' }))
    expect(recentSearches()).toEqual([])
    expect(screen.queryByRole('group', { name: 'Recent searches' })).not.toBeInTheDocument()
  })
})

describe('What a search led to', () => {
  it('keeps the search for the suppliers it showed, and for no others', async () => {
    renderRoute('/?view=suppliers&q=photography')
    await waitFor(() => expect(searchTokenFor('bloom-studio')).toBe(info.id))
    expect(searchTokenFor('someone-else')).toBeUndefined()
    rememberResults(info.id!, ['page-two'])
    expect(searchTokenFor('bloom-studio')).toBe(info.id)
    rememberResults('another', ['page-two'])
    expect(searchTokenFor('bloom-studio')).toBeUndefined()
  })
})

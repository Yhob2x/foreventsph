import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import * as feed from '@/lib/public/feed'
import * as taxonomy from '@/lib/taxonomy/public'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, listSuppliers: vi.fn(), getSupplier: vi.fn() }
})
vi.mock('@/lib/public/feed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/feed')>()
  return { ...actual, getFeed: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return {
    ...actual,
    listCategories: vi.fn(async () => [{ slug: 'photography', name: 'Photography', published_supplier_count: 1 }]),
    listLocations: vi.fn(async () => []),
    listEventTypes: vi.fn(async () => []),
  }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const photo = {
  id: '01jfeed000000000000000001',
  caption: null,
  alt_text: 'Garden wedding',
  image: { url: 'https://example.test/1.webp', width: 800, height: 600, large_url: 'https://example.test/1-l.webp' }, appreciations: 0, views: 0, appreciated: false,
  supplier: { slug: 'bloom-studio', name: 'Bloom Studio', logo_url: null, category: { slug: 'photography', name: 'Photography' } },
}
const homeFeedCalls = () => vi.mocked(feed.getFeed).mock.calls
const lastFeedFilters = () => homeFeedCalls().at(-1)?.[2]?.filters ?? {}
const search = (location: string) => new URLSearchParams(location.split('?')[1] ?? '')

describe('Home search, Work | Suppliers switch and Filter panel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(feed.getFeed).mockResolvedValue({ data: [photo], meta: { next_cursor: null, per_page: 24 } })
    vi.mocked(discovery.listSuppliers).mockResolvedValue({
      data: [{ slug: 'bloom-studio', name: 'Bloom Studio', tagline: 'Garden weddings', verification_status: 'verified', public_portfolio_count: 1, categories: [{ slug: 'photography', name: 'Photography' }], base_location: { slug: 'kabankalan-city', name: 'Kabankalan City' }, service_areas: [], event_types: [], services: [], packages: [], portfolio: [], appreciations: 0, saves: 0, views: 0, preview_photos: [], contact: {} }],
      meta: { current_page: 1, last_page: 1, per_page: 12, total: 1 },
    } as unknown as Awaited<ReturnType<typeof discovery.listSuppliers>>)
  })

  it('searching on Work filters the photo feed', async () => {
    const { router } = renderRoute('/')
    await userEvent.type(await screen.findByLabelText('Search work and suppliers'), 'bloom{Enter}')
    await waitFor(() => expect(router.state.location.search).toBe('?q=bloom'))
    await waitFor(() => expect(lastFeedFilters()).toMatchObject({ q: 'bloom' }))
  })

  it('a one-letter search is not sent', async () => {
    renderRoute('/?q=a')
    expect(await screen.findByRole('link', { name: /Garden wedding/ })).toBeInTheDocument()
    expect(lastFeedFilters().q).toBeUndefined()
  })

  it('the Suppliers switch shows the supplier list with the same filters', async () => {
    const { router } = renderRoute('/?q=bloom&location=kabankalan-city')
    await userEvent.click(await screen.findByRole('radio', { name: 'Suppliers' }))
    await waitFor(() => {
      const params = search(router.state.location.pathname + router.state.location.search)
      expect(params.get('view')).toBe('suppliers')
      expect(params.get('q')).toBe('bloom')
      expect(params.get('location')).toBe('kabankalan-city')
    })
    expect(await screen.findByRole('link', { name: 'Bloom Studio' })).toBeInTheDocument()
    expect(discovery.listSuppliers).toHaveBeenCalledWith(expect.objectContaining({ q: 'bloom', location: 'kabankalan-city' }))
    expect(screen.getByText('1 supplier found')).toBeInTheDocument()
  })

  it('For you turns off while searching', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [], interests: ['photography'] }))
    renderRoute('/?q=bloom')
    const forYou = await screen.findByRole('link', { name: 'For you' })
    expect(forYou).not.toHaveAttribute('aria-current')
    await waitFor(() => expect(homeFeedCalls().at(-1)?.[2]?.followed).toEqual([]))
  })

  it('invalid filter values in the address are ignored, not sent', async () => {
    renderRoute(`/?max_price=abc&verified=x&q=${'a'.repeat(101)}`)
    expect(await screen.findByRole('link', { name: /Garden wedding/ })).toBeInTheDocument()
    expect(lastFeedFilters()).toEqual(expect.not.objectContaining({ max_price: expect.anything() }))
    expect(lastFeedFilters().verified).toBeUndefined()
    expect(lastFeedFilters().q).toBeUndefined()
    expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument()
  })

  it('For you leaves the search, so it can be picked while searching', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [], interests: ['photography'] }))
    renderRoute('/?q=bloom&verified=1')
    expect(await screen.findByRole('link', { name: 'For you' })).toHaveAttribute('href', '/')
  })

  it('clears search and filters first, then the category, so an empty category is no dead end', async () => {
    vi.mocked(discovery.listSuppliers).mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 12, total: 0 } } as never)
    const { router } = renderRoute('/?view=suppliers&category=photography&verified=1')
    const clear = () => screen.findAllByRole('link', { name: 'Clear search and filters' })
    await userEvent.click((await clear())[0])
    await waitFor(() => expect(router.state.location.search).toBe('?view=suppliers&category=photography'))
    await userEvent.click((await clear())[0])
    await waitFor(() => expect(router.state.location.search).toBe('?view=suppliers'))
  })

  it('sort on Suppliers writes the address', async () => {
    const { router } = renderRoute('/?view=suppliers')
    await userEvent.click(await screen.findByRole('combobox', { name: 'Sort' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Price: low to high' }))
    await waitFor(() => expect(search(router.state.location.search).get('sort')).toBe('price_low'))
    await waitFor(() => expect(discovery.listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'price_low' })))
  })

  it('the Sort menu keeps one fixed width on both tabs, so the toolbar does not shift', async () => {
    renderRoute('/')
    const work = (await screen.findByRole('combobox', { name: 'Sort' })).className
    await userEvent.click(screen.getByRole('radio', { name: 'Suppliers' }))
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveTextContent('Recommended'))
    expect(screen.getByRole('combobox', { name: 'Sort' }).className).toBe(work)
    expect(work).toMatch(/\bw-48\b/)
  })

  it('the search pill turns teal only while typing, not when the Work | Suppliers switch is clicked', async () => {
    renderRoute('/')
    // The pill wraps the search form and the switch (from `sm`; on phones it is `display: contents`).
    const pill = (await screen.findByLabelText('Search work and suppliers')).closest('form')!.parentElement as HTMLElement
    expect(pill.className).not.toMatch(/focus-within:/)
    expect(pill.className).toContain('has-[input:focus]:border-ring')
  })

  it('sort on Work offers Most recent, Most appreciated and Most viewed, and sorts the feed', async () => {
    const { router } = renderRoute('/?feed=all')
    await userEvent.click(await screen.findByRole('combobox', { name: 'Sort' }))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['Most recent', 'Most appreciated', 'Most viewed'])
    await userEvent.click(screen.getByRole('option', { name: 'Most appreciated' }))
    await waitFor(() => expect(search(router.state.location.search).get('sort')).toBe('appreciated'))
    await waitFor(() => expect(homeFeedCalls().at(-1)?.[2]?.filters).toMatchObject({ sort: 'appreciated' }))
    expect(screen.getByRole('heading', { name: 'Most appreciated' })).toBeInTheDocument()
  })

  it('sort on Suppliers offers Most viewed and sends it to the supplier list (WP-3.5)', async () => {
    const { router } = renderRoute('/?view=suppliers')
    await userEvent.click(await screen.findByRole('combobox', { name: 'Sort' }))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['Recommended', 'Recently published', 'Price: low to high', 'Price: high to low', 'Most viewed'])
    await userEvent.click(screen.getByRole('option', { name: 'Most viewed' }))
    await waitFor(() => expect(search(router.state.location.search).get('sort')).toBe('most_viewed'))
    await waitFor(() => expect(vi.mocked(discovery.listSuppliers).mock.calls.at(-1)?.[0]).toMatchObject({ sort: 'most_viewed' }))
  })

  it('a Suppliers sort in the address is ignored on Work', async () => {
    renderRoute('/?feed=all&sort=price_low')
    await waitFor(() => expect(homeFeedCalls().length).toBeGreaterThan(0))
    expect(homeFeedCalls().at(-1)?.[2]?.filters?.sort).toBeUndefined()
    expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveTextContent('Most recent')
  })

  it('the Filter panel applies a change at once', async () => {
    const { router } = renderRoute('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    await userEvent.click(screen.getByLabelText('Verified suppliers only'))
    await waitFor(() => expect(search(router.state.location.search).get('verified')).toBe('1'))
    expect(screen.getByRole('button', { name: 'Filter (1)' })).toBeInTheDocument()
    // With the panel closed the page still says what is filtered, and can undo it.
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter: Verified' }))
    await waitFor(() => expect(search(router.state.location.search).get('verified')).toBeNull())
    expect(screen.queryByRole('list', { name: 'Filters in use' })).not.toBeInTheDocument()
  })

  it('the Filter panel says when its lists fail to load, and retries them', async () => {
    const user = userEvent.setup()
    vi.mocked(taxonomy.listEventTypes).mockRejectedValueOnce(new Error('down'))
    renderRoute('/')
    await user.click(await screen.findByRole('button', { name: 'Filter' }))
    const panel = document.getElementById('discovery-filters') as HTMLElement
    await user.click(await within(panel).findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(within(panel).queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument())
    expect(taxonomy.listEventTypes).toHaveBeenCalledTimes(2)
  })

  it('Home says when the category chips fail to load, and retries them', async () => {
    const user = userEvent.setup()
    vi.mocked(taxonomy.listCategories).mockRejectedValueOnce(new Error('down'))
    renderRoute('/')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('navigation', { name: 'Filter by category' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('Escape closes the Filter panel and returns focus', async () => {
    renderRoute('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    screen.getByLabelText('Location').focus()
    await userEvent.keyboard('{Escape}')
    expect(document.getElementById('discovery-filters')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Filter' }))
  })

  it('the panel above the results on phones closes to show them: by its button, a search or another tab', async () => {
    renderRoute('/')
    const open = async () => userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    const panel = () => document.getElementById('discovery-filters')
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Show results' }))
    expect(panel()).toBeNull()
    expect(screen.getByRole('button', { name: 'Filter' })).toHaveFocus()
    await open()
    await userEvent.type(screen.getByLabelText('Search work and suppliers'), 'cake{Enter}')
    expect(panel()).toBeNull()
    await open()
    await userEvent.click(screen.getByRole('radio', { name: 'Suppliers' }))
    expect(panel()).toBeNull()
  })

  it('a budget like 5k is not sent', async () => {
    renderRoute('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    await userEvent.type(screen.getByLabelText('Price up to (₱)'), '5k{Enter}')
    expect(await screen.findByRole('link', { name: /Garden wedding/ })).toBeInTheDocument()
    expect(lastFeedFilters().max_price).toBeUndefined()
  })

  it('Category in the panel sets the category', async () => {
    const { router } = renderRoute('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    const panel = document.getElementById('discovery-filters') as HTMLElement
    await userEvent.selectOptions(within(panel).getByLabelText('Category'), await within(panel).findByRole('option', { name: 'Photography' }))
    await waitFor(() => expect(search(router.state.location.search).get('category')).toBe('photography'))
  })

  it('Home keeps focused cards clear of the fixed footer bar', async () => {
    const { router } = renderRoute('/')
    await screen.findByRole('link', { name: /Garden wedding/ })
    expect(document.documentElement.style.scrollPaddingBottom).toBe('4rem')
    await router.navigate('/about')
    await waitFor(() => expect(document.documentElement.style.scrollPaddingBottom).toBe(''))
  })

  it('a budget written as 5,000 or ₱5000 is applied as 5000', async () => {
    const { router } = renderRoute('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    await userEvent.type(screen.getByLabelText('Price up to (₱)'), '₱5,000{Enter}')
    await waitFor(() => expect(search(router.state.location.search).get('max_price')).toBe('5000'))
    expect(screen.getByRole('button', { name: 'Filter (1)' })).toBeInTheDocument()
  })

  it('pages with their own search bar have no second one in the header', async () => {
    const first = renderRoute('/categories/photography')
    expect(document.getElementById('header-search')).toBeNull()
    first.unmount()
    renderRoute('/about')
    expect(document.getElementById('header-search')).not.toBeNull()
  })

  it('a budget that is not a number says so and is not applied', async () => {
    const { router } = renderRoute('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    const input = screen.getByLabelText('Price up to (₱)')
    await userEvent.type(input, 'cheap{Enter}')
    expect(input).toHaveAccessibleDescription('Enter a number, e.g. 5000')
    expect(search(router.state.location.search).get('max_price')).toBeNull()
  })

  it('the chip row leaves room for the active ring and focus outlines', async () => {
    renderRoute('/')
    const nav = await screen.findByRole('navigation', { name: 'Filter by category' })
    expect(nav).toHaveClass('py-1', 'pl-1')
  })

  describe('grid and endless scroll', () => {
    const second = { ...photo, id: '01jfeed000000000000000002', alt_text: 'Church baptism' }
    let observed: IntersectionObserverCallback | null = null
    beforeEach(() => {
      vi.mocked(feed.getFeed).mockImplementation(async (_category, cursor) =>
        cursor === 'c2'
          // A photo published while someone scrolls can push one they already saw onto the next page.
          ? { data: [photo, second], meta: { next_cursor: null, per_page: 24 } }
          : { data: [photo], meta: { next_cursor: 'c2', per_page: 24 } },
      )
    })
    afterEach(() => {
      observed = null
      vi.unstubAllGlobals()
    })

    it('loads the next page when the end of the grid comes into view', async () => {
      vi.stubGlobal('IntersectionObserver', class {
        constructor(callback: IntersectionObserverCallback) { observed = callback }
        observe() {}
        disconnect() {}
      })
      renderRoute('/')
      await screen.findByRole('link', { name: /Garden wedding/ })
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
      await waitFor(() => expect(observed).not.toBeNull())
      observed?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
      expect(await screen.findByRole('link', { name: /Church baptism/ })).toBeInTheDocument()
      expect(homeFeedCalls().some((call) => call[1] === 'c2')).toBe(true)
      expect(screen.getAllByRole('link', { name: /Garden wedding/ })).toHaveLength(1)
      expect(await screen.findByText("You've seen all the work.")).toBeInTheDocument()
    })

    it('keeps the loaded work when the next page fails, and retries it', async () => {
      vi.stubGlobal('IntersectionObserver', class {
        constructor(callback: IntersectionObserverCallback) { observed = callback }
        observe() {}
        disconnect() {}
      })
      renderRoute('/')
      await screen.findByRole('link', { name: /Garden wedding/ })
      const working = vi.mocked(feed.getFeed).getMockImplementation()!
      vi.mocked(feed.getFeed).mockRejectedValue(new Error('offline'))
      await waitFor(() => expect(observed).not.toBeNull())
      observed?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
      const retry = await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 })
      expect(screen.getByRole('link', { name: /Garden wedding/ })).toBeInTheDocument()
      vi.mocked(feed.getFeed).mockImplementation(working)
      await userEvent.click(retry)
      expect(await screen.findByRole('link', { name: /Church baptism/ })).toBeInTheDocument()
    })

    it('keeps loading while the end of the grid stays in view', async () => {
      vi.mocked(feed.getFeed).mockImplementation(async (_category, cursor) =>
        cursor === 'c3'
          ? { data: [{ ...photo, id: '01jfeed000000000000000003', alt_text: 'Debut lights' }], meta: { next_cursor: null, per_page: 24 } }
          : cursor === 'c2'
            ? { data: [second], meta: { next_cursor: 'c3', per_page: 24 } }
            : { data: [photo], meta: { next_cursor: 'c2', per_page: 24 } },
      )
      vi.stubGlobal('IntersectionObserver', class {
        constructor(callback: IntersectionObserverCallback) { observed = callback }
        observe() {}
        disconnect() {}
      })
      renderRoute('/')
      await screen.findByRole('link', { name: /Garden wedding/ })
      await waitFor(() => expect(observed).not.toBeNull())
      observed?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
      expect(await screen.findByRole('link', { name: /Debut lights/ })).toBeInTheDocument()
    })

    it('falls back to a Load more button without IntersectionObserver', async () => {
      vi.stubGlobal('IntersectionObserver', undefined)
      renderRoute('/')
      await userEvent.click(await screen.findByRole('button', { name: 'Load more' }))
      expect(await screen.findByRole('link', { name: /Church baptism/ })).toBeInTheDocument()
    })

    it('a chip with no photos shows just its name', async () => {
      renderRoute('/')
      const chip = await screen.findByRole('link', { name: 'Photography' })
      expect(chip.querySelector('img')).toBeNull()
    })

    it('a chip shows a real photo of its category without a feed request of its own', async () => {
      vi.mocked(taxonomy.listCategories).mockResolvedValueOnce([{ slug: 'photography', name: 'Photography', published_supplier_count: 1, thumbnail_url: photo.image.url }] as never)
      renderRoute('/')
      const chip = await screen.findByRole('link', { name: 'Photography' })
      expect(chip.querySelector('img')).toHaveAttribute('src', photo.image.url)
      await screen.findByRole('link', { name: /Garden wedding/ })
      expect(feed.getFeed).toHaveBeenCalledTimes(1)
    })

    it('loads the feed once for people with topics: it waits for the account', async () => {
      vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [], interests: ['photography'] }))
      renderRoute('/', { signedIn: true })
      await screen.findByRole('link', { name: /Garden wedding/ })
      expect(feed.getFeed).toHaveBeenCalledTimes(1)
      expect(homeFeedCalls()[0][2]?.followed).toEqual(['photography'])
    })

    it('guests get the feed without waiting for the account answer', async () => {
      vi.mocked(authApi.fetchMe).mockReturnValue(new Promise(() => {}))
      renderRoute('/', { signedIn: false })
      expect(await screen.findByRole('link', { name: /Garden wedding/ })).toBeInTheDocument()
    })

    it('loads the first row of photos at once and the rest when it comes near', async () => {
      const photos = Array.from({ length: 7 }, (_, i) => ({ ...photo, id: `photo-${i}`, alt_text: `Work ${i}` }))
      vi.mocked(feed.getFeed).mockResolvedValue({ data: photos, meta: { next_cursor: null, per_page: 24 } })
      renderRoute('/')
      expect(await screen.findByAltText('Work 0')).toHaveAttribute('loading', 'eager')
      expect(screen.getByAltText('Work 6')).toHaveAttribute('loading', 'lazy')
      // The photos a visitor sees first are not sent after the ones further down.
      expect(screen.getByAltText('Work 0')).toHaveAttribute('fetchpriority', 'high')
      expect(screen.getByAltText('Work 6')).not.toHaveAttribute('fetchpriority')
    })

    it('steps from one album to the next in the feed', async () => {
      const id = (n: number) => `01jphoto000000000000000000${n}`
      const albumId = (n: number) => `01jalbum000000000000000000${n}`
      const card = (n: number) => ({ ...photo, id: id(n), alt_text: `Cover ${n}`, album: { id: albumId(n), title: `Shoot ${n}` }, photos: 2, supplier: { ...photo.supplier, slug: `studio-${n}` } })
      vi.mocked(feed.getFeed).mockResolvedValue({ data: [card(1), { ...photo, id: id(9) }, card(2)], meta: { next_cursor: null, per_page: 24 } })
      vi.mocked(discovery.getSupplier).mockImplementation(async (slug) => {
        const n = Number(slug.slice(-1))
        return discovery.supplierSchema.parse({
          slug, name: `Studio ${n}`, contact: {},
          portfolio: [n, n + 4].map((i) => ({ id: id(i), caption: null, alt_text: `Player ${i}`, image_url: `https://example.test/${i}.webp`, width: 8, height: 6, album: { id: albumId(n), title: `Shoot ${n}` } })),
          albums: [{ id: albumId(n), title: `Shoot ${n}`, description: null, event_type: null, location: null, event_month: null, category: null, cover: null, items: [id(n), id(n + 4)], count: 2 }],
        })
      })
      renderRoute('/')
      await userEvent.click(await screen.findByRole('link', { name: /Cover 1/ }))
      const album = await screen.findByRole('dialog', { name: 'All photos in Shoot 1' })
      await userEvent.click(within(album).getByRole('button', { name: 'Next album' }))
      const next = await screen.findByRole('dialog', { name: 'All photos in Shoot 2' })
      expect(within(next).getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['Player 2', 'Player 6'])
      window.history.back()
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(screen.getByRole('link', { name: /Cover 1/ })).toBeInTheDocument()
    })

    it('opens an album over the feed, and steps past it in the photo viewer', async () => {
      const id = (n: number) => `01jphoto000000000000000000${n}`
      const albumId = '01jalbum0000000000000000001'
      const card = { ...photo, id: id(1), alt_text: 'Team cover', album: { id: albumId, title: 'Team shoot' }, photos: 2 }
      vi.mocked(feed.getFeed).mockResolvedValue({ data: [{ ...photo, id: id(5), alt_text: 'Cake' }, card, { ...photo, id: id(6), alt_text: 'Stage' }], meta: { next_cursor: null, per_page: 24 } })
      vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
        slug: 'bloom-studio', name: 'Bloom Studio', contact: {},
        portfolio: [1, 2].map((n) => ({ id: id(n), caption: null, alt_text: `Player ${n}`, image_url: `https://example.test/${n}.webp`, width: 8, height: 6, album: { id: albumId, title: 'Team shoot' } })),
        albums: [{ id: albumId, title: 'Team shoot', description: null, event_type: null, location: null, event_month: null, category: null, cover: null, items: [id(1), id(2)], count: 2 }],
      }))
      renderRoute('/')
      const link = await screen.findByRole('link', { name: /Team cover/ })
      await userEvent.click(link)
      const album = await screen.findByRole('dialog', { name: 'All photos in Team shoot' })
      expect(within(album).getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['Player 1', 'Player 2'])
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(link).toHaveFocus()

      await userEvent.click(screen.getByRole('link', { name: /Cake/ }))
      const viewer = await screen.findByRole('dialog', { name: 'Photo by Bloom Studio' })
      await userEvent.click(within(viewer).getByRole('button', { name: 'Next photo' }))
      expect(within(viewer).getByRole('img', { name: 'Stage' })).toBeInTheDocument()
    })

    it('the Work | Suppliers switch works with the arrow keys', async () => {
      const { router } = renderRoute('/')
      const work = await screen.findByRole('radio', { name: 'Work' })
      act(() => work.focus())
      await userEvent.keyboard('{ArrowRight>}') // held: Radix moves the choice while the key is down
      await waitFor(() => expect(router.state.location.search).toBe('?view=suppliers'))
      expect(await screen.findByRole('radio', { name: 'Suppliers' })).toBeChecked()
    })

    it('heading says Latest work for guests, with no Personalize link', async () => {
      renderRoute('/')
      expect(await screen.findByRole('heading', { level: 2, name: 'Latest work' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Personalize your feed' })).toBeNull()
    })

    it('signed-in users with topics see For you and Personalize your feed', async () => {
      vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [], interests: ['photography'] }))
      renderRoute('/')
      expect(await screen.findByRole('heading', { level: 2, name: 'For you' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Personalize your feed' })).toHaveAttribute('href', '/topics')
    })
  })
})

import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { FilterValues, SidebarValues } from '@/components/public/filter-sidebar'
import { usePageUrl, useSearchParams } from '@/hooks/use-search-params'
import { isDate, manilaToday } from '@/lib/availability'
import { getBestOf } from '@/lib/public/best-of'
import { rememberSearch } from '@/lib/public/search-session'
import { feedKey, getFeed, type FeedFilters, type FeedItem, type WorkSort } from '@/lib/public/feed'

// Filter panel keys (WP-2.2b); `sort` and `page` belong to the Suppliers tab only.
const PANEL_KEYS = ['location', 'event', 'date', 'min_price', 'max_price', 'verified', 'packages', 'guests', 'attr'] as const
// `attr=key:option,…` (WP-2.12): at most 6 pairs, the API's limit.
const ATTR_PATTERN = /^[a-z0-9-]+:[a-z0-9-]+(,[a-z0-9-]+:[a-z0-9-]+){0,5}$/

/** A filter the page fixes, e.g. the category on /categories/{slug} (WP-2.3a). */
export type Locked = { category?: string; location?: string }

/**
 * Home's discovery state from the address (WP-2.2b/c): view, search, Filter panel, sort and page.
 * Category and location pages pass their own value as `locked`; it never comes from the address.
 * `defaultView` is the tab shown when the address has no `view`.
 */
export function useDiscoveryState(locked: Locked = {}, defaultView: 'work' | 'suppliers' = 'work') {
  const [params, setParams] = useSearchParams()
  const { pathname } = usePageUrl()
  // Menu and catalog category pages open on Suppliers (WP-2.12, §7); `view` in the address always wins.
  const rawView = params.get('view')
  const view: 'work' | 'suppliers' = rawView === 'suppliers' || rawView === 'work' ? rawView : defaultView
  const category = locked.category ?? params.get('category') ?? ''
  const rawQ = params.get('q') ?? ''
  // The API rejects a search shorter than 2 characters, so it is ignored instead.
  const q = rawQ.trim().length >= 2 && rawQ.trim().length <= 100 ? rawQ.trim() : ''
  // Values the API would reject (422) are ignored, so a bad link or a typo never breaks the page.
  const valid = (key: (typeof PANEL_KEYS)[number], value: string) =>
    key === 'min_price' || key === 'max_price' ? /^\d{1,10}(\.\d+)?$/.test(value)
      : key === 'date' ? isDate(value) && value >= manilaToday() // an old link: that day is over
      : key === 'verified' ? value === '1' || value === '0'
      : key === 'packages' ? value === '1'
      : key === 'guests' ? /^[1-9]\d{0,4}$/.test(value) && Number(value) <= 65535
      // Category details need exactly one category.
      : key === 'attr' ? category !== '' && ATTR_PATTERN.test(value)
      : value.length <= 160
  // "Search instead for …" (WP-9.8): the words as typed, without spelling corrections.
  const filters: FeedFilters = { q: q || undefined, exact: q && params.get('exact') === '1' ? '1' : undefined }
  for (const key of PANEL_KEYS) {
    const value = params.get(key) ?? ''
    filters[key] = value && valid(key, value) ? value : undefined
  }
  // Part of the date, so it is not counted or kept without one (WP-9.50).
  const availability = params.get('availability') ?? ''
  if (filters.date && ['available', 'limited', 'all'].includes(availability)) filters.availability = availability
  // A range written the wrong way round in the address keeps its highest price only.
  if (Number(filters.min_price) > Number(filters.max_price)) filters.min_price = undefined
  if (locked.location) filters.location = locked.location
  // The page's own fixed filter is not counted on the Filter button; a price range is one filter.
  const activeFilters = PANEL_KEYS.filter((key) => filters[key] && !(key === 'location' && locked.location) && !(key === 'min_price' && filters.max_price)).length
  // Work tab sort (Behance's menu, owner 2026-12-21): only values the feed API accepts; anything else means newest.
  const rawSort = params.get('sort') ?? ''
  const workSort: WorkSort | undefined = view === 'work' && (rawSort === 'appreciated' || rawSort === 'viewed') ? rawSort : undefined
  filters.sort = workSort
  const sortOptions = view === 'work'
    ? [['newest', 'Most recent'], ['appreciated', 'Most appreciated'], ['viewed', 'Most viewed']]
    : [['relevance', 'Recommended'], ['newest', 'Recently published'], ['price_low', 'Price: low to high'], ['price_high', 'Price: high to low'], ['most_viewed', 'Most viewed']]
  const sortDefault = view === 'work' ? 'newest' : 'relevance'
  const sortValue = view === 'work' ? (workSort ?? 'newest') : (sortOptions.some(([value]) => value === rawSort) ? rawSort : 'relevance')

  /** Same address with `changes` applied; an empty value removes the key, and paging always resets. */
  const withParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    next.delete('page')
    // Details and guests belong to one category's filters (WP-2.12): a new category starts without them.
    if ('category' in changes && changes.category !== category) {
      next.delete('attr')
      next.delete('guests')
    }
    if (changes.date === '') next.delete('availability')
    // "As typed" was said about the words before.
    if ('q' in changes) next.delete('exact')
    for (const [key, value] of Object.entries(changes)) {
      if (key in locked) continue
      if (value) next.set(key, value)
      else next.delete(key)
    }
    return next
  }
  const href = (changes: Record<string, string>) => {
    const next = withParams(changes).toString()
    return next ? `${pathname}?${next}` : pathname
  }
  /** Another category with everything else kept; a category page has its own address per category. */
  const categoryHref = (slug: string) => {
    if (!locked.category) return href({ category: slug, q: '' })
    const next = withParams({ q: '', attr: '', guests: '' }).toString()
    // A service in one town stays in that town (WP-5.2).
    return `${locked.location ? `/locations/${locked.location}` : '/categories'}/${slug}${next ? `?${next}` : ''}`
  }
  const sidebarValues: SidebarValues = {
    category,
    location: locked.location ?? params.get('location') ?? '',
    event: params.get('event') ?? '',
    date: params.get('date') ?? '',
    min_price: params.get('min_price') ?? '',
    max_price: params.get('max_price') ?? '',
    verified: params.get('verified') ?? '',
    packages: params.get('packages') ?? '',
    guests: params.get('guests') ?? '',
    attr: params.get('attr') ?? '',
  }
  const supplierFilters = {
    ...filters,
    category: category || undefined,
    // A value from another tab or a typo in the address means the default, never an error page.
    sort: (view === 'suppliers' && sortValue !== 'relevance' ? sortValue : undefined) as FilterValues['sort'] | undefined,
    page: /^[1-9]\d{0,5}$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 1,
  }

  return {
    params, setParams, view, category, rawQ, q, filters, activeFilters, workSort, sortOptions, sortDefault, sortValue,
    sidebarValues, supplierFilters, withParams, href, categoryHref, locked,
    /** This page without search or filters. The chosen category goes last, once nothing else is left to clear, so an empty category is no dead end. */
    clearHref: href({ ...(rawQ || activeFilters > 0 ? {} : { category: '' }), q: '', location: '', event: '', date: '', min_price: '', max_price: '', verified: '', packages: '', guests: '', attr: '', page: '' }),
    search: (text: string) => {
      rememberSearch(text)
      setParams(withParams({ q: text.trim() }))
    },
    showView: (next: 'work' | 'suppliers') => setParams(withParams({ view: next === defaultView ? '' : next, sort: '' })),
  }
}

export type DiscoveryState = ReturnType<typeof useDiscoveryState>

/** The Work tab's photo feed; `followed` is the signed-in user's topics for "For you" (WP-2.1). `ready`: false while it is not known yet which feed to load. */
export function useWorkFeed(state: DiscoveryState, followed: string[] = [], ready = true) {
  return useInfiniteQuery({
    queryKey: feedKey(state.category, followed, state.filters),
    queryFn: ({ pageParam }) => getFeed(state.category, pageParam, { followed, filters: state.filters }),
    enabled: state.view === 'work' && ready,
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
    placeholderData: keepPreviousData,
  })
}

/** "Best of foreventsPh": the newest admin picks (WP-2.4). */
export const useBestOf = (enabled = true) => useQuery({ queryKey: ['public-feed', 'curated'], queryFn: () => getBestOf(null, 12), enabled })

/**
 * Photos for the supplier slide of the home hero (WP-9.40): admin picks first, then the feed in its own order. An album
 * with a pick does not come again. Undefined until both are known, so photos do not change places on screen.
 */
export function useWallWorks(feed: FeedItem[] | undefined, enabled = true) {
  const best = useBestOf(enabled)
  if (!feed || best.isLoading) return undefined
  const picks = best.data?.data ?? []
  const shown = new Set(picks.flatMap((item) => [item.id, item.album?.id]).filter(Boolean))
  return [...picks, ...feed.filter((item) => !shown.has(item.id) && !(item.album && shown.has(item.album.id)))]
}

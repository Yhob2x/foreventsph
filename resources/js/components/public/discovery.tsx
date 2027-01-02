import { keepPreviousData, useQuery, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query'
import { CloseIcon, SearchIcon } from 'dafyn'
import { Link } from '@inertiajs/react'
import { RadioGroup } from 'radix-ui'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { DateSearch } from '@/components/public/date-search'
import { FeedAlbum } from '@/components/public/feed-album'
import { FeedCard } from '@/components/public/feed-card'
import { FilterSidebar, type SidebarValues } from '@/components/public/filter-sidebar'
import { PhotoViewer } from '@/components/public/on-demand'
import { SearchBox } from '@/components/public/search-box'
import { NoResults, RelatedSearches, SearchNotice } from '@/components/public/search-notes'
import { SupplierCard } from '@/components/public/supplier-card'
import { SortMenu } from '@/components/public/sort-menu'
import { ScrollRow } from '@/components/public/scroll-row'
import { SupplierResults } from '@/components/public/supplier-results'
import { Loading, SkeletonPortfolio, SkeletonSuppliers, SkeletonWork, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useBestOf, type DiscoveryState } from '@/hooks/use-discovery'
import { toApiError } from '@/lib/api'
import { dayLabel } from '@/lib/availability'
import { discoveryKeys, listSuppliers } from '@/lib/public/discovery'
import { getFeatured } from '@/lib/public/featured'
import { rememberResults } from '@/lib/public/search-session'
import { getSpotlight } from '@/lib/public/spotlight'
import { cardAlbum, feedItems, type FeedItem, type FeedPage } from '@/lib/public/feed'
import { priceRangeLabel } from '@/lib/format/price'
import { listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { scrollBehavior } from '@/lib/motion/reduced-motion'
import { cn } from '@/lib/utils'

/** What the Filter button hides on a closed panel, each removable. The page's own fixed filter is not listed. */
function ActiveFilters({ state }: { state: DiscoveryState }) {
  const { q, filters, locked, activeFilters, setParams, withParams } = state
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, enabled: !!filters.location && !locked.location })
  const events = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes, enabled: !!filters.event })
  const list = useRef<HTMLUListElement>(null)
  /** Place of the chip just removed: the focus goes to the one that takes it, or to the Filter button after the last. */
  const removed = useRef<number | null>(null)
  useEffect(() => {
    if (removed.current === null) return
    const chips = list.current?.querySelectorAll('button')
    const next = chips?.[Math.min(removed.current, chips.length - 1)] ?? document.querySelector<HTMLElement>('[aria-controls="discovery-filters"]')
    next?.focus({ preventScroll: true })
    removed.current = null
  }, [activeFilters, q])
  if (activeFilters === 0 && !q) return null
  const name = (list: { slug: string; name: string }[] | undefined, slug: string) => list?.find((item) => item.slug === slug)?.name ?? slug.replaceAll('-', ' ')
  const details = filters.attr?.split(',').length ?? 0
  const chips = ([
    ['q', q && `“${q}”`],
    ['location', filters.location && !locked.location && `Serves ${name(locations.data, filters.location)}`],
    ['event', filters.event && name(events.data, filters.event)],
    ['date', filters.date && `${filters.availability === 'available' ? 'Available' : filters.availability === 'limited' ? 'Limited' : 'Event'} on ${dayLabel(filters.date, { day: 'numeric', month: 'short', year: 'numeric' })}`],
    ['price', priceRangeLabel(filters.min_price, filters.max_price)],
    ['verified', filters.verified && (filters.verified === '1' ? 'Verified' : 'Not verified')],
    ['packages', filters.packages && 'With packages'],
    ['guests', filters.guests && `${Number(filters.guests).toLocaleString('en-PH')} guests`],
    ['attr', details > 0 && `${details} ${details === 1 ? 'detail' : 'details'}`],
  ] as const).flatMap(([key, label]) => (label ? [{ key, label }] : []))
  return (
    <ul ref={list} aria-label="Filters in use" className="flex flex-wrap gap-2 pb-4">
      {chips.map(({ key, label }, place) => (
        <li key={key}>
          <button type="button" aria-label={key === 'q' ? `Remove search: ${q}` : `Remove filter: ${label}`} onClick={() => { removed.current = place; setParams(withParams(key === 'price' ? { min_price: '', max_price: '' } : { [key]: '' })) }} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-subtle px-4 text-sm font-semibold text-brand-strong hover:bg-brand/15 sm:min-h-9">
            <span className="max-w-60 truncate">{label}</span><CloseIcon aria-hidden="true" className="size-4 shrink-0" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * Filter button, search pill with the Work | Suppliers switch, and Sort (Home, WP-2.2c), then the
 * Filter side panel next to `children`.
 */
export function DiscoveryLayout({ state, children }: { state: DiscoveryState; children: ReactNode }) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const closeFilters = () => {
    setFiltersOpen(false)
    filterButtonRef.current?.focus()
  }
  useEffect(() => {
    if (filtersOpen) panelRef.current?.querySelector<HTMLElement>('select:not([disabled]), input')?.focus()
  }, [filtersOpen])
  const { view, rawQ, activeFilters, sortValue, sortDefault, sortOptions, setParams, withParams } = state
  // The bar follows the page, so a search or sort made far down starts at the top of the new results.
  // Only for choices made here: Back keeps the place it returns to.
  const startRef = useRef<HTMLDivElement>(null)
  const beside = () => !!panelRef.current && getComputedStyle(panelRef.current).position === 'sticky'
  const showFromTop = () => {
    const top = startRef.current?.getBoundingClientRect().top ?? 0
    if (top < 0) window.scrollTo({ top: Math.max(0, window.scrollY + top - 72), behavior: scrollBehavior() })
  }

  /** On phones the panel stands above the results, so a new search or tab would change them out of sight. */
  const showResults = () => {
    if (!beside()) setFiltersOpen(false)
    showFromTop()
  }

  const search = (text: string) => {
    state.search(text)
    showResults()
  }

  return (
    <>
      <div ref={startRef} />
      {/*
        Stays under the 64px site header. Below `md` the search row comes first and slides behind the header
        (its 56px come off the offset), so one row of controls stays; it comes back while you type in it.
      */}
      <div className="sticky top-[calc(var(--header-height)-3.5rem)] z-20 -mx-4 flex flex-wrap items-center gap-2 bg-white px-4 pt-1 pb-3 has-[input:focus]:top-(--header-height) sm:mx-0 sm:px-0 md:top-(--header-height) md:flex-nowrap">
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 rounded-full px-4"
          aria-expanded={filtersOpen}
          aria-controls="discovery-filters"
          ref={filterButtonRef}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          {activeFilters > 0 ? `Filter (${activeFilters})` : 'Filter'}
        </Button>
        {/*
          From `sm` this wrapper draws the search pill with the Work | Suppliers switch inside it. On phones it
          is `contents`: the search gets its own row and the switch joins Filter and Sort on the second one,
          so work starts higher on the screen (UX_UI_AUDIT G-17). It is a plain div, so no meaning is lost.
        */}
        <div className="contents sm:order-first sm:flex sm:h-12 sm:w-full sm:items-center sm:gap-2 sm:rounded-full sm:border sm:border-border sm:bg-white sm:pr-1 sm:pl-4 sm:has-[input:focus]:border-ring md:order-none md:w-auto md:flex-1">
          <form role="search" aria-label="Search foreventsPh" onSubmit={(event) => { event.preventDefault(); search(String(new FormData(event.currentTarget).get('q') ?? '')) }} className="relative order-first w-full sm:order-none sm:h-full sm:w-auto sm:min-w-0 sm:flex-1">
            <div className="flex h-12 w-full min-w-0 items-center gap-2 rounded-full border border-border bg-white px-4 has-[input:focus]:border-ring sm:h-full sm:border-0 sm:bg-transparent sm:px-0">
              <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <SearchBox key={rawQ} id="home-search" label="Search work and suppliers" defaultValue={rawQ} placeholder="Search photographers, caterers, lights…" onSearch={search} categoryHref={state.categoryHref} className="h-full min-w-0 flex-1 bg-transparent text-base text-ellipsis outline-none" />
            </div>
          </form>
          <RadioGroup.Root aria-label="Show" value={view} onValueChange={(next) => { state.showView(next as typeof view); showResults() }} className="flex min-w-0 flex-1 shrink-0 gap-1 rounded-full bg-muted sm:flex-none sm:bg-transparent">
            {(['work', 'suppliers'] as const).map((option) => (
              <RadioGroup.Item
                key={option}
                value={option}
                className={cn('min-h-11 flex-1 rounded-full px-3 text-sm font-semibold transition-colors duration-150 sm:min-h-10 sm:px-4', view === option ? 'border border-border bg-white' : 'text-muted-foreground hover:text-foreground')}
              >
                {option === 'work' ? 'Work' : 'Suppliers'}
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        </div>
        <SortMenu value={sortValue} options={sortOptions} onChange={(value) => { setParams(withParams({ sort: value === sortDefault ? '' : value })); showFromTop() }} />
      </div>
      <div className="lg:flex lg:gap-8">
        {/* The panel ends above Home's fixed footer bar. Its side padding keeps boxes and focus rings from being cut where it scrolls. */}
        {filtersOpen && (
          <aside id="discovery-filters" ref={panelRef} aria-label="Filters" className="pb-6 lg:sticky lg:top-[calc(var(--header-height)+4rem)] lg:max-h-[calc(100dvh-var(--header-height)-7.5rem)] lg:-ml-1.5 lg:w-[292px] lg:shrink-0 lg:self-start lg:overflow-y-auto lg:px-1.5 [&_:is(a,button,input,select)]:scroll-mt-24">
            <FilterSidebar
              values={state.sidebarValues}
              locked={Object.keys(state.locked) as (keyof SidebarValues)[]}
              withDate={view === 'work'}
              onChange={(changes) => {
                setParams(withParams(changes))
                // Beside the results the panel stays in view; above them (phones) it must not move under the finger.
                if (beside()) showFromTop()
              }}
              onClose={() => { closeFilters(); showFromTop() }}
            />
          </aside>
        )}
        {/* Keyboard focus stops below the bar, not under it (WCAG 2.4.11). */}
        <div className="min-w-0 lg:flex-1 [&_:is(a,button)]:scroll-mt-20"><ActiveFilters state={state} />{children}</div>
      </div>
    </>
  )
}

/**
 * Labeled featured businesses (WP-4.4, OD-07) in their own strip above organic results. It never
 * changes, filters or reorders the organic list; a featured business still appears in its normal place.
 * Hidden on error and when there are none.
 */
function FeaturedStrip({ items, date }: { items: Awaited<ReturnType<typeof getFeatured>>; date?: string }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="featured-heading" className="mb-8 rounded-xl border border-border p-4 sm:p-5">
      <h3 id="featured-heading" className="font-bold">Featured suppliers</h3>
      <p className="pb-4 text-sm text-muted-foreground">Places businesses pay for, or that foreventsPh gives. The results below keep their usual order.</p>
      <ul className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ label, place, supplier }) => (
          <li key={supplier.slug} className="grid gap-2">
            <span className="w-fit rounded-full border border-foreground px-2 py-0.5 text-xs font-semibold">{label}</span>
            <SupplierCard supplier={supplier} level={4} place={place} date={date} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * Editor's picks (recognition audit R-3): suppliers the team chose for a while, on the unfiltered suppliers view only.
 * Labeled apart from paid Featured and from organic results, whose order it never changes. Hidden when there are none.
 */
function SpotlightStrip({ items }: { items: Awaited<ReturnType<typeof getSpotlight>> }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="spotlight-heading" className="mb-8 rounded-xl border border-border p-4 sm:p-5">
      <h3 id="spotlight-heading" className="text-lg font-bold">Editor&apos;s picks</h3>
      <p className="mt-0.5 pb-4 text-sm text-muted-foreground">Chosen by the foreventsPh team. Never paid for, and not a quality guarantee.</p>
      <ul className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ label, supplier }) => (
          <li key={supplier.slug} className="grid content-start gap-2">
            <span className="inline-flex h-6 w-fit items-center rounded-full bg-brand/10 px-2.5 text-xs font-semibold text-brand-strong">{label}</span>
            <SupplierCard supplier={supplier} level={4} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Suppliers tab: cards and paging. `empty` replaces the list when nothing is published here yet. */
export function SupplierSection({ state, empty }: { state: DiscoveryState; empty?: ReactNode }) {
  const suppliers = useQuery({
    queryKey: discoveryKeys.list(state.supplierFilters),
    queryFn: () => listSuppliers(state.supplierFilters),
    placeholderData: keepPreviousData,
  })
  const unfiltered = !state.q && state.activeFilters === 0
  // The strips above the list load beside it and show together with it, so they never push it down later.
  // A strip that fails or hangs holds a loaded list back for a moment only.
  // Paid places follow the same filters as the results, but not their page or sort.
  const { page: _page, sort: _sort, ...scope } = state.supplierFilters
  const featured = useQuery({ queryKey: ['public-featured', scope], queryFn: () => getFeatured(scope), placeholderData: keepPreviousData })
  const spotlight = useQuery({ queryKey: ['public-spotlight'], queryFn: getSpotlight, enabled: unfiltered })
  const [waited, setWaited] = useState(false)
  const loaded = !!suppliers.data
  useEffect(() => {
    if (!loaded) return
    const timer = setTimeout(() => setWaited(true), 600)
    return () => clearTimeout(timer)
  }, [loaded])
  const updating = suppliers.isPlaceholderData
  const info = updating ? undefined : suppliers.data?.meta.search
  useEffect(() => {
    if (info?.id && suppliers.data) rememberResults(info.id, suppliers.data.data.map((supplier) => supplier.slug))
  }, [info?.id, suppliers.data])
  return (
    <section aria-labelledby="suppliers-heading" className="pb-16">
      <h2 id="suppliers-heading" className="sr-only">Suppliers</h2>
      <DateSearch state={state} />
      {suppliers.isError && !suppliers.data ? (
        <div className="py-8"><FormAlert error={toApiError(suppliers.error)} onRetry={() => void suppliers.refetch()} /></div>
      ) : !suppliers.data || (!waited && (featured.isPending || spotlight.isLoading)) || (updating && suppliers.data.meta.total === 0) ? (
        <SkeletonSuppliers />
      ) : empty && unfiltered && suppliers.data.meta.total === 0 ? (
        empty
      ) : (
        <Updating busy={updating}>
          <SearchNotice state={state} info={info} />
          {unfiltered && <SpotlightStrip items={spotlight.data ?? []} />}
          <FeaturedStrip items={featured.data ?? []} date={state.filters.date} />
          <p role="status" className="pb-5 text-sm text-muted-foreground">{suppliers.data.meta.total === 1 ? '1 supplier' : `${suppliers.data.meta.total} suppliers`} found</p>
          <SupplierResults
            result={suppliers.data}
            date={state.filters.date}
            empty={<NoResults state={state} title="No suppliers found" />}
            onPage={(page) => {
              state.setParams(state.withParams({ page: String(page) }))
              window.scrollTo({ top: 0, behavior: scrollBehavior() })
            }}
          />
          <RelatedSearches state={state} info={info} />
        </Updating>
      )}
    </section>
  )
}

function toViewerPhoto(item: FeedItem) {
  return {
    id: item.id,
    url: item.image.large_url,
    srcset: item.image.srcset,
    width: item.image.width,
    height: item.image.height,
    alt: item.alt_text ?? item.caption ?? `Work by ${item.supplier.name}`,
    caption: item.caption,
    appreciations: item.appreciations,
    appreciated: item.appreciated,
    album: item.album?.id,
    supplier: { slug: item.supplier.slug, name: item.supplier.name, category: item.supplier.category?.slug ?? null },
  }
}

/**
 * "Best of foreventsPh" (WP-2.4): real admin picks above the Work grid, newest pick first.
 * Hidden on error and when there are no picks. Never called "Featured" (BR-251, BR-253).
 */
export function BestOfRow() {
  const picks = useBestOf()
  const items = picks.data?.data ?? []
  const [openId, setOpenId] = useState<string | null>(null)
  const openPhoto = openId ? items.findIndex((item) => item.id === openId) : -1
  if (items.length === 0 && !picks.isPending) return null
  const tile = 'w-[70%] shrink-0 snap-start sm:w-[calc((100%-3rem)/3)] xl:w-[calc((100%-4.5rem)/4)] 2xl:w-[calc((100%-6rem)/5)]'

  return (
    <section aria-labelledby="best-of-heading" className="pb-8">
      <h2 id="best-of-heading" className="pb-4 font-bold">Best of foreventsPh</h2>
      <p className="-mt-3 pb-4 text-sm text-muted-foreground">Hand-picked by the foreventsPh team. Picks are never paid for.</p>
      {picks.isPending ? (
        <Loading label="Loading hand-picked work…" className="flex gap-4 overflow-hidden pb-2 sm:gap-6">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className={tile}><SkeletonWork /></div>)}
        </Loading>
      ) : (
        <ScrollRow className="-mr-4 flex snap-x gap-4 pr-4 pb-2 sm:mr-0 sm:gap-6 sm:pr-0">
          {items.map((item, index) => (
            <div key={item.id} className={tile}>
              <FeedCard item={item} eager={index < 2} first={index < 2} onOpen={() => setOpenId(item.id)} />
            </div>
          ))}
        </ScrollRow>
      )}
      {openPhoto >= 0 && (
        <PhotoViewer photos={items.map(toViewerPhoto)} index={openPhoto} onIndex={(index) => setOpenId(items[index].id)} onClose={() => setOpenId(null)} />
      )}
    </section>
  )
}

/** Suppliers that came online lately (WP-9.20), newest first, so a new business is seen before it has counts. Nothing is paid or picked here. Small on purpose: the photos stay on the first screen (WP-9.21). */
export function NewSuppliersRow() {
  const query = useQuery({ queryKey: discoveryKeys.list({ sort: 'newest' }), queryFn: () => listSuppliers({ sort: 'newest' }) })
  const items = query.data?.data.slice(0, 8) ?? []
  if (items.length === 0 && !query.isPending) return null
  return (
    <section aria-labelledby="new-suppliers-heading" className="pb-4 sm:pb-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="new-suppliers-heading" className="font-bold">New on foreventsPh</h2>
        <Link href="/?view=suppliers&sort=newest" aria-label="See all new suppliers" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">See all</Link>
      </div>
      {query.isPending ? (
        <Loading label="Loading new suppliers…" className="flex gap-3 overflow-hidden pb-2">
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-16 w-56 shrink-0 rounded-full" />)}
        </Loading>
      ) : (
        <ScrollRow className="-mr-4 flex gap-3 pr-4 pb-2 sm:mr-0 sm:pr-0">
          {items.map((supplier) => (
            <Link key={supplier.slug} href={`/suppliers/${supplier.slug}`} className="flex h-16 w-56 shrink-0 items-center gap-3 rounded-full border border-border bg-white pr-5 pl-2 transition-colors duration-150 hover:border-foreground/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground font-bold text-white">
                {supplier.logo_url ? <img src={supplier.logo_url} alt="" className="size-full object-cover" /> : supplier.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{supplier.name}</span>
                {supplier.categories[0] && <span className="block truncate text-xs text-muted-foreground">{supplier.categories[0].name}</span>}
              </span>
            </Link>
          ))}
        </ScrollRow>
      )}
    </section>
  )
}

/** Work tab grid with a Load more button and the photo viewer (WP-2.2c, WP-9.45). The caller says what an area without any work and suppliers shows. `topics`: the feed is narrowed by followed topics, which the supplier list does not know. */
export function WorkGrid({ state, feed, empty, topics = false }: { state: DiscoveryState; feed: UseInfiniteQueryResult<InfiniteData<FeedPage>>; empty: ReactNode; topics?: boolean }) {
  const items = feedItems(feed.data?.pages)
  // Keyed by photo id, so a feed change (Back, another category) closes the viewer instead of showing another photo.
  const [openId, setOpenId] = useState<string | null>(null)
  // An album opens on its own; the viewer steps through the single photos.
  const openItem = items.find((item) => item.id === openId)
  const openAlbum = openItem && cardAlbum(openItem)
  const photos = items.filter((item) => !cardAlbum(item))
  const albums = items.filter(cardAlbum)
  const stepAlbum = (delta: number) => setOpenId(albums[(albums.findIndex((item) => item.id === openId) + delta + albums.length) % albums.length].id)
  const openPhoto = openId ? photos.findIndex((item) => item.id === openId) : -1

  // A search with nothing found has no results to keep on screen while the next one loads.
  const updating = feed.isPlaceholderData
  // The first page says how the search was read.
  const info = updating ? undefined : feed.data?.pages[0]?.meta.search
  useEffect(() => {
    if (info?.id && feed.data) rememberResults(info.id, feedItems(feed.data.pages).map((item) => item.supplier.slug))
  }, [info?.id, feed.data])
  if (feed.isPending || (updating && items.length === 0)) return <SkeletonPortfolio />
  if (feed.isError && !feed.data) return <div className="py-8"><FormAlert error={toApiError(feed.error)} onRetry={() => void feed.refetch()} /></div>
  if (items.length === 0) {
    if (topics) return empty
    return <><SearchNotice state={state} info={info} /><NoResults state={state} title="No work matches your search." empty={state.q || state.activeFilters > 0 ? undefined : empty} /></>
  }

  return (
    <>
      <SearchNotice state={state} info={info} />
      {info && <p role="status" className="pb-4 text-sm text-muted-foreground">{info.total === 1 ? '1 photo' : `${info.total.toLocaleString('en-PH')} photos`} found</p>}
      <Updating busy={updating} className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {/* The first row (5 columns at most) loads at once, the rest when it comes near (UI_UX_GUIDELINES §19). */}
        {items.map((item, index) => <FeedCard key={item.id} item={item} eager={index < 5} first={index < 2} onOpen={() => setOpenId(item.id)} />)}
      </Updating>
      {openAlbum && !updating && <FeedAlbum item={openItem} albumId={openAlbum.id} onStep={albums.length > 1 ? stepAlbum : undefined} onClose={() => setOpenId(null)} />}
      {openPhoto >= 0 && !updating && (
        <PhotoViewer
          photos={photos.map(toViewerPhoto)}
          index={openPhoto}
          onIndex={(index) => setOpenId(photos[index].id)}
          onClose={() => setOpenId(null)}
        />
      )}
      {feed.isFetchNextPageError && !feed.isFetchingNextPage && (
        <div className="mt-8"><FormAlert error={toApiError(feed.error)} onRetry={() => void feed.fetchNextPage()} /></div>
      )}
      <p role="status" className="mt-8 text-center text-sm text-muted-foreground">
        {updating ? '' : feed.isFetchingNextPage ? 'Loading more work…' : !feed.hasNextPage ? "You've seen all the work." : ''}
      </p>
      {feed.hasNextPage && !updating && !feed.isFetchNextPageError && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" size="lg" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
            Load more
          </Button>
        </div>
      )}
      {!feed.hasNextPage && <RelatedSearches state={state} info={info} />}
    </>
  )
}

/** Grey empty-state panel used on discovery pages. */
export function EmptyPanel({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg bg-muted px-6 py-16 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children}
    </div>
  )
}

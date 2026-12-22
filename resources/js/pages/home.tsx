import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { SearchIcon, SortIcon } from 'dafyn'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { FormAlert } from '@/components/auth/form-alert'
import type { FilterValues } from '@/components/public/discovery-filters'
import { CategoryChip } from '@/components/public/category-chip'
import { FeedCard } from '@/components/public/feed-card'
import { FilterSidebar, type SidebarValues } from '@/components/public/filter-sidebar'
import { PhotoViewer } from '@/components/public/photo-viewer'
import { SupplierResults } from '@/components/public/supplier-results'
import { Button } from '@/components/ui/button'
import { useLoadMoreOnScroll } from '@/hooks/use-load-more-on-scroll'
import { useMe } from '@/hooks/use-me'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { discoveryKeys, listSuppliers } from '@/lib/public/discovery'
import { feedKey, getFeed, type FeedFilters, type WorkSort } from '@/lib/public/feed'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { toApiError } from '@/lib/api'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

// Filter panel keys (WP-2.2b); `sort` and `page` belong to the Suppliers tab only.
const PANEL_KEYS = ['location', 'event', 'max_price', 'verified'] as const
type Sort = FilterValues['sort']

function chipClass(active: boolean) {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap',
    active ? 'border-foreground bg-foreground text-white' : 'border-border bg-white hover:border-foreground',
  )
}

/** Home: Behance-style grid of real portfolio work with endless scroll (ADR-0005, UI_UX_GUIDELINES §9, WP-2.2c). */
export function HomePage() {
  usePublicSeo('', 'Discover local event suppliers, explore their portfolios, and compare services for your celebration in Kabankalan City.')
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'suppliers' ? 'suppliers' : 'work'
  const category = params.get('category') ?? ''
  const rawQ = params.get('q') ?? ''
  // The API rejects a search shorter than 2 characters, so it is ignored instead.
  const q = rawQ.trim().length >= 2 && rawQ.trim().length <= 100 ? rawQ.trim() : ''
  // Values the API would reject (422) are ignored, so a bad link or a typo never breaks the page.
  const valid = (key: (typeof PANEL_KEYS)[number], value: string) =>
    key === 'max_price' ? /^\d+(\.\d+)?$/.test(value) : key === 'verified' ? value === '1' || value === '0' : value.length <= 160
  const filters: FeedFilters = { q: q || undefined }
  for (const key of PANEL_KEYS) {
    const value = params.get(key) ?? ''
    filters[key] = value && valid(key, value) ? value : undefined
  }
  const activeFilters = PANEL_KEYS.filter((key) => filters[key]).length
  // Work tab sort (Behance's menu, owner 2026-12-21): only values the feed API accepts; anything else means newest.
  const rawSort = params.get('sort') ?? ''
  const workSort: WorkSort | undefined = view === 'work' && (rawSort === 'appreciated' || rawSort === 'viewed') ? rawSort : undefined
  filters.sort = workSort
  const sortOptions = view === 'work'
    ? [['newest', 'Most recent'], ['appreciated', 'Most appreciated'], ['viewed', 'Most viewed']]
    : [['relevance', 'Recommended'], ['newest', 'Recently published'], ['price_low', 'Price: low to high'], ['price_high', 'Price: high to low']]
  const sortDefault = view === 'work' ? 'newest' : 'relevance'
  const sortValue = view === 'work' ? (workSort ?? 'newest') : (sortOptions.some(([value]) => value === rawSort) ? rawSort : 'relevance')
  // Signed-in users with topics see "For you" first (WP-2.1); any search or filter shows matches from everyone.
  const me = useMe().data
  const interests = me?.interests ?? []
  const forYou = interests.length > 0 && view === 'work' && !category && params.get('feed') !== 'all' && !q && activeFilters === 0
  const followed = forYou ? interests : []
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })

  /** Same address with `changes` applied; an empty value removes the key, and paging always resets. */
  const withParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    return next
  }
  const href = (changes: Record<string, string>) => {
    const next = withParams(changes).toString()
    return next ? `/?${next}` : '/'
  }
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setParams(withParams({ q: String(new FormData(event.currentTarget).get('q') ?? '').trim() }))
  }
  const showView = (next: 'work' | 'suppliers') => setParams(withParams({ view: next === 'suppliers' ? 'suppliers' : '', sort: '' }))

  const [filtersOpen, setFiltersOpen] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const closeFilters = () => {
    setFiltersOpen(false)
    filterButtonRef.current?.focus()
  }
  useEffect(() => {
    if (filtersOpen) panelRef.current?.querySelector<HTMLElement>('select, input')?.focus()
  }, [filtersOpen])
  const sidebarValues: SidebarValues = {
    category,
    location: params.get('location') ?? '',
    event: params.get('event') ?? '',
    max_price: params.get('max_price') ?? '',
    verified: params.get('verified') ?? '',
  }

  const supplierFilters = { ...filters, category: category || undefined, sort: (params.get('sort') || undefined) as Sort | undefined, page: Number(params.get('page') ?? 1) }
  const suppliers = useQuery({
    queryKey: discoveryKeys.list(supplierFilters),
    queryFn: () => listSuppliers(supplierFilters),
    enabled: view === 'suppliers',
  })
  const feed = useInfiniteQuery({
    queryKey: feedKey(category, followed, filters),
    queryFn: ({ pageParam }) => getFeed(category, pageParam, { followed, filters }),
    enabled: view === 'work',
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
  })
  const items = feed.data?.pages.flatMap((page) => page.data) ?? []
  const loadMore = useLoadMoreOnScroll(() => void feed.fetchNextPage(), view === 'work' && feed.hasNextPage && !feed.isFetchingNextPage, feed.data?.pages.length ?? 0)
  // Keyed by photo id, so a feed change (Back, another category) closes the viewer instead of showing another photo.
  const [openId, setOpenId] = useState<string | null>(null)
  const openPhoto = openId ? items.findIndex((item) => item.id === openId) : -1
  const withWork = categories.data?.filter((c) => c.published_supplier_count > 0) ?? []

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      <section className="pt-6 pb-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">Find the people behind your best celebrations.</h1>
          <p className="mt-2 text-lg text-muted-foreground">Real work from event suppliers around Kabankalan City.</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 pb-4 md:flex-nowrap">
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 rounded-full px-4"
          aria-expanded={filtersOpen}
          aria-controls="home-filters"
          ref={filterButtonRef}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          {activeFilters > 0 ? `Filter (${activeFilters})` : 'Filter'}
        </Button>
        <form role="search" aria-label="Search foreventsPh" onSubmit={search} className="order-last w-full md:order-none md:w-auto md:flex-1">
          <label htmlFor="home-search" className="sr-only">Search work and suppliers</label>
          <div className="flex h-12 items-center gap-2 rounded-full border border-border bg-white pr-1 pl-4 has-[input:focus]:border-ring">
            <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <input key={rawQ} id="home-search" name="q" type="search" maxLength={100} defaultValue={rawQ} placeholder="Search photographers, caterers, lights…" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
            <div role="radiogroup" aria-label="Show" className="flex shrink-0 gap-1">
              {(['work', 'suppliers'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={view === option}
                  onClick={() => showView(option)}
                  className={cn('min-h-10 rounded-full px-3 text-sm font-semibold sm:px-4', view === option ? 'border border-border bg-white' : 'text-muted-foreground hover:text-foreground')}
                >
                  {option === 'work' ? 'Work' : 'Suppliers'}
                </button>
              ))}
            </div>
          </div>
        </form>
        <Select value={sortValue} onValueChange={(value) => setParams(withParams({ sort: value === sortDefault ? '' : value }))}>
          {/* One fixed width for both tabs, so the search pill does not jump when switching. */}
          <SelectTrigger aria-label="Sort" className="ml-auto h-11 w-48 shrink-0 gap-2 rounded-full border-border bg-white px-4 text-sm font-semibold hover:bg-muted data-[size=default]:h-11 md:ml-0">
            <SortIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-left"><SelectValue /></span>
          </SelectTrigger>
          <SelectContent position="popper" align="end" sideOffset={6} className="min-w-52 rounded-xl border border-border bg-white p-1.5 shadow-lg ring-0">
            {sortOptions.map(([value, label]) => (
              <SelectItem key={value} value={value} className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold data-[state=checked]:text-brand-strong! data-[state=checked]:**:text-brand-strong! focus:bg-muted">
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="lg:flex lg:gap-8">
        {filtersOpen && (
          <aside id="home-filters" ref={panelRef} aria-label="Filters" className="pb-6 lg:w-[280px] lg:shrink-0">
            <FilterSidebar values={sidebarValues} onChange={(changes) => setParams(withParams(changes))} onClose={closeFilters} />
          </aside>
        )}
        <div className="min-w-0 lg:flex-1">
      <div className="flex items-start gap-2 pb-6">
        {withWork.length > 0 && (
          <nav aria-label="Filter by category" className="-mr-4 flex min-w-0 gap-2 overflow-x-auto py-1 pr-4 pl-1 sm:mr-0 sm:pr-0">
            {interests.length > 0 && view === 'work' && (
              <Link href={href({ category: '', feed: '', q: '', location: '', event: '', max_price: '', verified: '' })} aria-current={forYou ? 'true' : undefined} className={chipClass(forYou)}>For you</Link>
            )}
            <Link
              href={href({ category: '', feed: interests.length > 0 && view === 'work' ? 'all' : '' })}
              aria-current={category === '' && !forYou ? 'true' : undefined}
              className={chipClass(category === '' && !forYou)}
            >
              All
            </Link>
            {withWork.map((c) => (
              <CategoryChip key={c.slug} category={c} to={href({ category: c.slug, feed: '' })} active={category === c.slug} />
            ))}
          </nav>
        )}
      </div>

      {view === 'suppliers' ? (
        <section aria-labelledby="suppliers-heading" className="pb-16">
          <h2 id="suppliers-heading" className="sr-only">Suppliers</h2>
          {suppliers.isPending ? (
            <p role="status" className="py-16 text-center text-muted-foreground">Loading suppliers…</p>
          ) : suppliers.isError ? (
            <div className="py-8"><FormAlert error={toApiError(suppliers.error)} onRetry={() => void suppliers.refetch()} /></div>
          ) : (
            <>
              <p role="status" className="pb-5 text-sm text-muted-foreground">{suppliers.data.meta.total} suppliers found</p>
              <SupplierResults
                result={suppliers.data}
                onPage={(page) => {
                  setParams(withParams({ page: String(page) }))
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            </>
          )}
        </section>
      ) : (
      <section aria-labelledby="feed-heading" className="pb-16">
        <div className="flex min-h-11 items-center justify-between gap-3 pb-4">
          <h2 id="feed-heading" className="font-bold">{forYou ? 'For you' : workSort === 'appreciated' ? 'Most appreciated' : workSort === 'viewed' ? 'Most viewed' : 'Latest work'}</h2>
          {me && (
            <Button asChild variant="outline" className="h-11 rounded-full px-4">
              <Link href="/topics">Personalize your feed</Link>
            </Button>
          )}
        </div>
        {feed.isPending ? (
          <p role="status" className="py-16 text-center text-muted-foreground">Loading work…</p>
        ) : feed.isError ? (
          <div className="py-8"><FormAlert error={toApiError(feed.error)} onRetry={() => void feed.refetch()} /></div>
        ) : items.length === 0 && forYou ? (
          <div className="rounded-lg bg-muted px-6 py-16 text-center">
            <p className="text-lg font-semibold">No work in your topics yet.</p>
            <p className="mt-2 text-muted-foreground">Suppliers are still adding photos. See everything for now, or change your topics.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button asChild><Link href="/?feed=all">See all work</Link></Button>
              <Button asChild variant="outline"><Link href="/topics">Change topics</Link></Button>
            </div>
          </div>
        ) : items.length === 0 && (q || activeFilters > 0) ? (
          <div className="rounded-lg bg-muted px-6 py-16 text-center">
            <p className="text-lg font-semibold">No work matches your search.</p>
            <p className="mt-2 text-muted-foreground">Try other words, or remove a filter.</p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-lg bg-muted px-6 py-16 text-center">
            <p className="text-lg font-semibold">No published work here yet.</p>
            <p className="mt-2 text-muted-foreground">Suppliers in Kabankalan City are setting up their profiles. Are you one of them?</p>
            <Button asChild className="mt-5"><Link href="/supplier/register">Show your work</Link></Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {items.map((item) => <FeedCard key={item.id} item={item} variant="grid" onOpen={() => setOpenId(item.id)} />)}
            </div>
            {openPhoto >= 0 && (
              <PhotoViewer
                photos={items.map((item) => ({
                  id: item.id,
                  url: item.image.large_url,
                  alt: item.alt_text ?? item.caption ?? `Work by ${item.supplier.name}`,
                  caption: item.caption,
                  appreciations: item.appreciations,
                  appreciated: item.appreciated,
                  supplier: { slug: item.supplier.slug, name: item.supplier.name, category: item.supplier.category?.slug ?? null },
                }))}
                index={openPhoto}
                onIndex={(index) => setOpenId(items[index].id)}
                onClose={() => setOpenId(null)}
              />
            )}
            <div ref={loadMore.ref} aria-hidden="true" />
            <p role="status" className="mt-8 text-center text-sm text-muted-foreground">
              {feed.isFetchingNextPage ? 'Loading more work…' : !feed.hasNextPage ? "You've seen all the work." : ''}
            </p>
            {feed.hasNextPage && !loadMore.supported && (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" size="lg" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </section>
      )}

        </div>
      </div>

    </div>
  )
}

export default HomePage

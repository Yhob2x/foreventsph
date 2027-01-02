import { useEffect, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { SupplierCard } from '@/components/public/supplier-card'
import { Loading, SkeletonSuppliers, SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import type { DiscoveryState } from '@/hooks/use-discovery'
import type { SearchInfo } from '@/lib/public/discovery'
import { getAlternatives, type SearchAlternatives } from '@/lib/public/search'
import { correctRecentSearch } from '@/lib/public/search-session'

const textLink = 'inline-flex min-h-11 items-center font-semibold text-brand-strong underline underline-offset-4 sm:min-h-0'

/** How the search was read (WP-9.8): a corrected spelling with the way back, or a question. Filters stay as they are. */
export function SearchNotice({ state, info }: { state: DiscoveryState; info?: SearchInfo }) {
  // Recent searches keep the right spelling, not the mistake.
  useEffect(() => {
    if (info?.corrected) correctRecentSearch(info.query, info.used)
  }, [info?.corrected, info?.query, info?.used])
  if (!info || (!info.corrected && !info.suggestion)) return null
  return (
    <div className="pb-4 text-base">
      {info.corrected && (
        <>
          <p role="status">Showing results for <strong>{info.used}</strong></p>
          <p className="text-sm">Search instead for <Link href={state.href({ q: info.query, exact: '1' })} className={textLink}>{info.query}</Link></p>
        </>
      )}
      {info.suggestion && <p>Did you mean <Link href={state.href({ q: info.suggestion })} onClick={() => correctRecentSearch(info.query, info.suggestion!)} className={textLink}>{info.suggestion}</Link>?</p>}
    </div>
  )
}

function Chips({ title, items }: { title: string; items: { key: string; label: string; href: string }[] }) {
  if (items.length === 0) return null
  return (
    <nav aria-label={title}>
      <p aria-hidden="true" className="pb-2 text-sm font-semibold">{title}</p>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => <li key={item.key}><Link href={item.href} className={chipClass(false)}>{item.label}</Link></li>)}
      </ul>
    </nav>
  )
}

const categoryChips = (state: DiscoveryState, categories: SearchInfo['related_categories']) =>
  categories.map((c) => ({ key: c.slug, label: c.name, href: state.categoryHref(c.slug) }))

/** Ways on from a search that found something, after its results. */
export function RelatedSearches({ state, info }: { state: DiscoveryState; info?: SearchInfo }) {
  if (!info || info.total === 0 || (info.related_searches.length === 0 && info.related_categories.length === 0)) return null
  return (
    <div className="mt-10 grid gap-5 border-t border-border pt-6">
      <Chips title="Related searches" items={info.related_searches.map((term) => ({ key: term, label: term, href: state.href({ q: term }) }))} />
      <Chips title="Explore related categories" items={categoryChips(state, info.related_categories)} />
    </div>
  )
}

function SupplierGrid({ suppliers, date }: { suppliers: SearchAlternatives['suppliers']; date?: string }) {
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {suppliers.map((supplier) => <SupplierCard key={supplier.slug} supplier={supplier} level={3} date={date} />)}
    </div>
  )
}

/**
 * A search or filter without results (WP-9.8). Says so first; below it, clearly apart, suppliers the same search finds
 * elsewhere or without the other filters. The customer's own filters are not changed. If the ideas fail to load, the
 * message and "Clear" still stand. On the Work tab suppliers can match when no photo does: then they are the answer.
 * `empty` replaces the message where nothing was searched.
 */
export function NoResults({ state, title, empty }: { state: DiscoveryState; title: string; empty?: ReactNode }) {
  const { page: _page, sort: _sort, ...filters } = state.supplierFilters
  const more = useQuery({ queryKey: ['search-alternatives', filters], queryFn: () => getAlternatives(filters), retry: false })
  const found = more.data
  if (state.view === 'work') {
    if (more.isPending) return <SkeletonSuppliers />
    if (found?.relaxed === 'photos') {
      return (
        <section aria-labelledby="matching-suppliers-heading">
          <h2 id="matching-suppliers-heading" className="text-lg font-semibold">{empty ? `No photos here yet, but ${found.total === 1 ? '1 supplier is' : `${found.total} suppliers are`} listed` : `No photos match, but ${found.total === 1 ? '1 supplier does' : `${found.total} suppliers do`}`}</h2>
          <p className="mt-1 pb-5 text-muted-foreground">Open a profile to see what they offer, and message them for free.</p>
          <SupplierGrid suppliers={found.suppliers} date={filters.date} />
          {found.total > found.suppliers.length && <Button asChild variant="outline" className="mt-8 h-11"><Link href={state.href({ view: 'suppliers', sort: '' })}>See all {found.total} suppliers</Link></Button>}
        </section>
      )
    }
  }
  if (empty) return empty
  return (
    <div className="grid gap-8">
      <div className="rounded-lg bg-muted px-6 py-12 text-center">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-2 text-muted-foreground">Try other words, or remove a filter.</p>
        <Button asChild variant="outline" className="mt-5 h-11"><Link href={state.clearHref}>Clear search and filters</Link></Button>
      </div>
      {more.isPending && <Loading label="Looking for other suppliers…"><SkeletonText lines={2} /></Loading>}
      {found && found.suppliers.length > 0 && (
        <section aria-labelledby="alternatives-heading">
          <div className="flex flex-wrap items-center justify-between gap-x-4 pb-4">
            <h2 id="alternatives-heading" className="font-bold">{found.relaxed === 'photos' ? 'Suppliers that match' : found.relaxed === 'availability' ? 'Others to ask about your date' : found.relaxed === 'location' ? 'The same search in other places' : 'Without your other filters'}</h2>
            <Link href={`/?${new URLSearchParams({ view: 'suppliers', ...found.query })}`} className={textLink}>
              {found.total === 1 ? 'See this supplier' : `See all ${found.total} suppliers`}
            </Link>
          </div>
          <SupplierGrid suppliers={found.suppliers} date={'date' in found.query ? filters.date : undefined} />
        </section>
      )}
      {found && <Chips title="Explore related categories" items={categoryChips(state, found.related_categories)} />}
    </div>
  )
}

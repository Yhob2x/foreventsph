import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPlans } from '@/components/event-plans/published-plan-card'
import { fieldClass, labelClass } from '@/components/planner/event-form'
import { FullPackageCard } from '@/components/public/full-package-card'
import { Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount, withCommas } from '@/lib/format/price'
import { isFirstLoad } from '@/lib/keep-previous'
import { fullPackagesKey, listFullPackages, type FullPackageFilters } from '@/lib/public/full-packages'
import { listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { cn } from '@/lib/utils'

const gridClass = 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3'

/** Filters from the address. A value the API would refuse is ignored, so a bad link never breaks the page. */
function filtersFrom(params: URLSearchParams): FullPackageFilters {
  const value = (key: string, valid: RegExp) => {
    const text = params.get(key)?.trim() ?? ''
    return valid.test(text) ? text : undefined
  }
  const guests = value('guests', /^[1-9]\d{0,4}$/)
  return {
    event_type: value('event_type', /^[\w-]{1,160}$/),
    location: value('location', /^[\w-]{1,160}$/),
    max_price: value('max_price', /^\d{1,10}(\.\d{1,2})?$/),
    guests: Number(guests) <= 65535 ? guests : undefined,
    page: Number(value('page', /^[1-9]\d{0,2}$/) ?? 1),
  }
}

/** Full packages (WP-8.2): one organizer in charge of the whole event, for one price. */
export function FullPackagesPage() {
  usePublicSeo('Full event packages', 'Hire one organizer for your whole event in Negros. One price, one person in charge of all suppliers.')
  const [params, setParams] = useSearchParams()
  const filters = filtersFrom(params)
  const page = filters.page ?? 1
  const query = useQuery({ queryKey: fullPackagesKey(filters), queryFn: () => listFullPackages(filters), placeholderData: keepPreviousData })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const events = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const form = useRef<HTMLFormElement>(null)
  const results = useRef<HTMLHeadingElement>(null)
  const filtered = !!(filters.event_type || filters.location || filters.max_price || filters.guests)

  // The typed fields keep their focus while they apply, so Back and Clear write the address into them here.
  useEffect(() => {
    const now = filtersFrom(params)
    for (const key of ['max_price', 'guests'] as const) {
      const input = form.current?.elements.namedItem(key)
      if (input instanceof HTMLInputElement) input.value = withCommas(now[key] ?? '')
    }
  }, [params])

  /** Everything in the form, with the changed menu on top; a new search always starts at page 1. */
  const apply = (changes: Record<string, string> = {}) => {
    if (!form.current?.reportValidity()) return
    const next = Object.fromEntries([...new FormData(form.current)].map(([key, value]) => [key, String(value).trim()]))
    next.max_price = cleanAmount(next.max_price ?? '') ?? ''
    setParams(Object.fromEntries(Object.entries({ ...next, ...changes }).filter(([, value]) => value)))
  }
  const goTo = (next: number) => {
    const target = new URLSearchParams(params)
    if (next > 1) target.set('page', String(next))
    else target.delete('page')
    setParams(target)
    results.current?.focus()
  }
  const total = query.data?.meta.total ?? 0
  const lastPage = query.data?.meta.last_page ?? 1
  const nothingYet = !filtered && !query.isPlaceholderData && query.data?.meta.total === 0

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">Full event packages</h1>
        <p className="mt-2 text-muted-foreground">Hire one organizer for the whole event. They bring the suppliers and take care of the details, for one price.</p>
        <p className="mt-2 text-sm text-muted-foreground">Already planning? Open Budget in <Link href="/account/plans" className="font-semibold text-brand-strong underline">your plan</Link> to compare it with a package.</p>
      </div>

      <form ref={form} role="search" aria-label="Full packages" onSubmit={(event) => { event.preventDefault(); apply() }} className={cn('mt-8 grid grid-cols-2 items-end gap-4 sm:rounded-xl sm:border sm:border-border sm:p-5 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]', nothingYet && 'hidden')}>
        <label className={labelClass}>Event type
          <select name="event_type" value={filters.event_type ?? ''} onChange={(event) => apply({ event_type: event.target.value })} className={fieldClass}>
            <option value="">{events.isPending ? 'Loading…' : 'Any event'}</option>
            {events.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className={labelClass}>Town
          <select name="location" value={filters.location ?? ''} onChange={(event) => apply({ location: event.target.value })} className={fieldClass}>
            <option value="">{locations.isPending ? 'Loading…' : 'All of Negros'}</option>
            {locations.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className={labelClass}>Price up to (₱)
          <input name="max_price" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} maxLength={20} defaultValue={withCommas(filters.max_price ?? '')} onBlur={(event) => { event.target.value = withCommas(event.target.value) }} placeholder="Any" className={fieldClass} />
        </label>
        <label className={labelClass}>Guests
          <input name="guests" type="number" inputMode="numeric" min="1" max="65535" defaultValue={filters.guests ?? ''} placeholder="Any" className={fieldClass} />
        </label>
        <Button type="submit" className="col-span-2 h-11 px-6 lg:col-span-1">Search</Button>
      </form>

      <div className="mt-8 flex min-h-11 flex-wrap items-center gap-x-4">
        <h2 ref={results} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold outline-none">Packages</h2>
        <p role="status" className="text-sm text-muted-foreground">{query.data && !query.isPlaceholderData ? `${total.toLocaleString('en-PH')} ${total === 1 ? 'package' : 'packages'}` : ''}</p>
        {filtered && <button type="button" onClick={() => setParams({})} className="min-h-11 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">Clear filters</button>}
      </div>

      <div className="mt-4">
        {isFirstLoad(query) && !query.isError && <SkeletonPlans count={6} label="Loading packages…" className={gridClass} />}
        {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
        {!query.isPlaceholderData && query.data?.data.length === 0 && (
          <div className="rounded-xl bg-muted px-6 py-12 text-center">
            {total > 0 ? <>
              <p className="text-lg font-semibold">There is no page {page}</p>
              <Button type="button" variant="outline" className="mt-4 h-11 px-6" onClick={() => goTo(1)}>Go to the first page</Button>
            </> : filtered ? <>
              <p className="text-lg font-semibold">No packages match your search</p>
              <p className="mt-2 text-sm text-muted-foreground">Remove a filter, or plan it yourself with suppliers you choose.</p>
              <Button type="button" variant="outline" className="mt-4 h-11 px-6" onClick={() => setParams({})}>Show all packages</Button>
            </> : <>
              <p className="text-lg font-semibold">No full packages yet</p>
              <p className="mt-2 text-sm text-muted-foreground">You can plan it yourself and choose each supplier.</p>
              <Button asChild className="mt-4 h-11 px-6"><Link href="/event-planner">Plan it yourself</Link></Button>
            </>}
          </div>
        )}
        {query.data && query.data.data.length > 0 && (
          <Updating busy={query.isPlaceholderData}>
            {/* One package alone in a grid of three looks lost, so it gets one wide card. */}
            <ul className={total === 1 ? 'max-w-5xl' : gridClass}>{query.data.data.map((item) => <li key={item.id} className="min-w-0"><FullPackageCard item={item} wide={total === 1} /></li>)}</ul>
            {lastPage > 1 && (
              <nav aria-label="Package pages" className="mt-10 flex items-center justify-between gap-4">
                <Button type="button" variant="outline" className="h-11" disabled={page <= 1} onClick={() => goTo(page - 1)}>Previous</Button>
                <p className="text-sm text-muted-foreground tabular-nums">Page {page} of {lastPage}</p>
                <Button type="button" variant="outline" className="h-11" disabled={page >= lastPage} onClick={() => goTo(page + 1)}>Next</Button>
              </nav>
            )}
          </Updating>
        )}
      </div>

      <aside className="mt-12 flex flex-col gap-4 rounded-xl bg-muted p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="font-semibold">Do you organize whole events?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Add a package under Services and packages and choose the event it covers.</p>
        </div>
        <Button asChild variant="outline" className="h-11 shrink-0 bg-background px-5"><Link href="/supplier/register">List your business</Link></Button>
      </aside>
    </div>
  )
}

export default FullPackagesPage

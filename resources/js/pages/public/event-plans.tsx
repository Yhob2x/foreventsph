import { Link } from '@inertiajs/react'
import { SlidersIcon } from 'dafyn'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { PlanCover } from '@/components/event-plans/plan-cover'
import { planGridClass, PublishedPlanCard, SkeletonPlans } from '@/components/event-plans/published-plan-card'
import { fieldClass, labelClass } from '@/components/planner/event-form'
import { Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { eventPlanKeys, listPublishedPlans, type PublishedPlanFilters } from '@/lib/event-plans'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount } from '@/lib/format/price'
import { isFirstLoad } from '@/lib/keep-previous'
import { listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { cn } from '@/lib/utils'

const TEXT_KEYS = ['q', 'max_budget', 'min_guests', 'max_guests'] as const
const guests = (value: string) => /^[1-9]\d{0,4}$/.test(value) && Number(value) <= 65535

/** Filters from the address. A value the API would refuse is ignored, so a bad link never breaks the page. */
function filtersFrom(params: URLSearchParams): PublishedPlanFilters {
  const value = (key: string, valid: (value: string) => boolean) => {
    const text = params.get(key)?.trim() ?? ''
    return text && valid(text) ? text : undefined
  }
  const short = (text: string) => text.length <= 160
  return {
    q: value('q', (text) => text.length <= 100),
    event_type: value('event_type', short),
    location: value('location', short),
    max_budget: value('max_budget', (text) => /^\d{1,10}(\.\d{1,2})?$/.test(text)),
    min_guests: value('min_guests', guests),
    max_guests: value('max_guests', guests),
    sort: params.get('sort') === 'most_copied' ? 'most_copied' : undefined,
    page: Number(value('page', (text) => /^[1-9]\d{0,2}$/.test(text)) ?? 1),
  }
}

/** "Discover Event Plans" (WP-6.1): plans people published. Search, filters and page live in the address. */
export function EventPlansPage() {
  usePublicSeo('Discover event plans', 'Browse event plans other people shared, and use one as the start of your own.')
  const [params, setParams] = useSearchParams()
  const filters = filtersFrom(params)
  const page = filters.page ?? 1
  const query = useQuery({ queryKey: eventPlanKeys.published(filters), queryFn: () => listPublishedPlans(filters), placeholderData: keepPreviousData })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const events = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const form = useRef<HTMLFormElement>(null)
  const results = useRef<HTMLHeadingElement>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtered = Object.entries(filters).some(([key, value]) => value !== undefined && key !== 'sort' && key !== 'page')

  // The typed fields keep their focus while they apply, so Back and Clear write the address into them here.
  useEffect(() => {
    for (const key of TEXT_KEYS) {
      const input = form.current?.elements.namedItem(key)
      if (input instanceof HTMLInputElement) input.value = params.get(key) ?? ''
    }
  }, [params])

  /** Everything in the form, with the changed menu on top; a new search always starts at page 1. */
  const apply = (changes: Record<string, string> = {}) => {
    const data = new FormData(form.current!)
    const next = Object.fromEntries([...data].map(([key, value]) => [key, String(value).trim()]))
    next.max_budget = cleanAmount(next.max_budget ?? '') ?? ''
    Object.assign(next, changes)
    if (next.sort === 'newest') next.sort = ''
    setParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value)))
  }
  const choose = (key: string, value: string) => {
    if (form.current?.reportValidity()) apply({ [key]: value })
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    apply()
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
  const chosen = [filters.location, filters.event_type, filters.max_budget, filters.min_guests, filters.max_guests].filter(Boolean).length
  const nothingShared = !filtered && !query.isPlaceholderData && query.data?.meta.total === 0
  const filterClass = cn(labelClass, !filtersOpen && 'max-md:hidden')

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight">Discover event plans</h1>
          <p className="mt-2 text-muted-foreground">Plans other people shared. Use one as the start of your own.</p>
        </div>
        <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/plans/new">Start your own plan</Link></Button>
      </div>

      <form ref={form} role="search" aria-label="Event plans" onSubmit={submit} onInvalidCapture={() => setFiltersOpen(true)} className={cn('mt-8 grid grid-cols-2 items-end gap-4 md:grid-cols-4 xl:grid-cols-[2fr_repeat(6,minmax(0,1fr))_auto]', nothingShared && 'hidden')}>
        <label className={`${labelClass} col-span-2 xl:col-span-1`}>Search by title or theme
          <input name="q" type="search" maxLength={100} defaultValue={params.get('q') ?? ''} placeholder="For example garden wedding" className={fieldClass} />
        </label>
        <Button type="button" variant="outline" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)} className={cn('h-11 md:hidden', filtersOpen && 'col-span-2')}>
          <SlidersIcon aria-hidden="true" /> Filters{chosen > 0 && ` (${chosen})`}
        </Button>
        <label className={filterClass}>Town
          <select name="location" value={filters.location ?? ''} onChange={(event) => choose('location', event.target.value)} className={fieldClass}>
            <option value="">{locations.isPending ? 'Loading…' : 'All of Negros'}</option>
            {locations.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className={filterClass}>Event type
          <select name="event_type" value={filters.event_type ?? ''} onChange={(event) => choose('event_type', event.target.value)} className={fieldClass}>
            <option value="">{events.isPending ? 'Loading…' : 'Any event'}</option>
            {events.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className={filterClass}>Budget up to
          <input name="max_budget" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} maxLength={20} defaultValue={params.get('max_budget') ?? ''} placeholder="Any" className={fieldClass} />
        </label>
        <label className={filterClass}>Guests from
          <input name="min_guests" type="number" inputMode="numeric" min="1" max="65535" defaultValue={params.get('min_guests') ?? ''} placeholder="Any" className={fieldClass} />
        </label>
        <label className={filterClass}>Guests to
          <input name="max_guests" type="number" inputMode="numeric" min="1" max="65535" defaultValue={params.get('max_guests') ?? ''} placeholder="Any" className={fieldClass} />
        </label>
        <label className={filterClass}>Sort by
          <select name="sort" value={filters.sort ?? 'newest'} onChange={(event) => choose('sort', event.target.value)} className={fieldClass}>
            <option value="newest">Newest</option>
            <option value="most_copied">Most used</option>
          </select>
        </label>
        <Button type="submit" className={cn('h-11 px-6 md:col-span-1', filtersOpen && 'col-span-2')}>Search</Button>
      </form>

      <div className="mt-8 flex min-h-11 flex-wrap items-center gap-x-4">
        <h2 ref={results} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold outline-none">Event plans</h2>
        <p role="status" className="text-sm text-muted-foreground">{query.data && !query.isPlaceholderData ? `${total.toLocaleString('en-PH')} ${total === 1 ? 'plan' : 'plans'}` : ''}</p>
        {filtered && <button type="button" onClick={() => setParams(filters.sort ? { sort: filters.sort } : {})} className="min-h-11 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">Clear filters</button>}
      </div>

      <div className="mt-4">
        {isFirstLoad(query) && !query.isError && <SkeletonPlans />}
        {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
        {!query.isPlaceholderData && query.data?.data.length === 0 && (
          <div className="rounded-xl bg-muted px-6 py-12 text-center">
            {total > 0 ? <>
              <p className="text-lg font-semibold">There is no page {page}</p>
              <Button type="button" variant="outline" className="mt-4 h-11 px-6" onClick={() => goTo(1)}>Go to the first page</Button>
            </> : filtered ? <>
              <p className="text-lg font-semibold">No plans match your search</p>
              <p className="mt-2 text-sm text-muted-foreground">{Number(params.get('min_guests')) > Number(params.get('max_guests') || Infinity) ? '"Guests from" is higher than "Guests to".' : 'Remove a filter or try another word.'}</p>
              <Button type="button" variant="outline" className="mt-4 h-11 px-6" onClick={() => setParams({})}>Show all plans</Button>
            </> : <>
              <PlanCover className="mx-auto mb-5 h-36 max-w-sm rounded-lg" />
              <p className="text-lg font-semibold">No plans have been shared yet</p>
              <p className="mt-2 text-sm text-muted-foreground">Start your own, and share it when it is ready.</p>
              <Button asChild className="mt-4 h-11 px-6"><Link href="/account/plans/new">Start planning</Link></Button>
            </>}
          </div>
        )}
        {query.data && query.data.data.length > 0 && (
          <Updating busy={query.isPlaceholderData}>
            <ul className={planGridClass}>
              {query.data.data.map((plan) => <li key={plan.slug} className="min-w-0"><PublishedPlanCard plan={plan} /></li>)}
            </ul>
            {lastPage > 1 && (
              <nav aria-label="Event plan pages" className="mt-10 flex items-center justify-between gap-4">
                <Button type="button" variant="outline" className="h-11" disabled={page <= 1} onClick={() => goTo(page - 1)}>Previous</Button>
                <p className="text-sm text-muted-foreground tabular-nums">Page {page} of {lastPage}</p>
                <Button type="button" variant="outline" className="h-11" disabled={page >= lastPage} onClick={() => goTo(page + 1)}>Next</Button>
              </nav>
            )}
          </Updating>
        )}
      </div>
    </div>
  )
}

export default EventPlansPage

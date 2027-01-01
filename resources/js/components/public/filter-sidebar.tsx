import { useQuery } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { ChevronDownIcon } from 'dafyn'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { toApiError } from '@/lib/api'
import { discoveryKeys, getCategory } from '@/lib/public/discovery'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { cn } from '@/lib/utils'

export type SidebarValues = { category: string; location: string; event: string; date: string; max_price: string; verified: string; packages: string; guests: string; attr: string }
/** All discovery filters, Suppliers sort included. */
export type FilterValues = SidebarValues & { q: string; sort: 'relevance' | 'newest' | 'price_low' | 'price_high' | 'most_viewed' }

const field = 'h-11 w-full rounded-lg border border-input bg-white px-3 text-base disabled:bg-muted disabled:text-muted-foreground'

function Section({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-b border-border py-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold">
        {title}
        <ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="pb-3">{children}</div>
    </details>
  )
}

/**
 * Home's Filter side panel (WP-2.2c, Behance pattern): collapsible sections that apply a change at once.
 * Escape closes it; the caller returns focus to the Filter button. `locked` fields (a category or
 * location page's own value, WP-2.3a) show their value but cannot be changed or cleared.
 */
export function FilterSidebar({ values, locked = [], onChange, onClose }: {
  values: SidebarValues
  locked?: (keyof SidebarValues)[]
  onChange: (changes: Partial<SidebarValues>) => void
  onClose: () => void
}) {
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const events = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  // Without this a failed list leaves its dropdown silently empty.
  const failed = [categories, locations, events].filter((query) => query.isError)
  // One selected category's guests filter and details (WP-2.12, §6); never with no category or several.
  const selected = useQuery({ queryKey: discoveryKeys.category(values.category), queryFn: () => getCategory(values.category), enabled: values.category !== '' })
  const category = values.category ? selected.data : undefined
  const active = (Object.keys(values) as (keyof SidebarValues)[]).some((key) => values[key] && !locked.includes(key))
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
  }
  // Budget applies on blur or Enter, so typing does not fire a request per key.
  // "₱5,000" and "5 000" mean 5000; anything else is not applied and says so.
  const [budgetError, setBudgetError] = useState(false)
  const applyBudget = (value: string) => {
    const amount = value.replace(/[₱,\s]/g, '')
    const ok = amount === '' || /^\d+(\.\d+)?$/.test(amount)
    setBudgetError(!ok)
    if (ok && amount !== values.max_price) onChange({ max_price: amount })
  }

  const [today] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))
  const [guestsError, setGuestsError] = useState(false)
  const applyGuests = (value: string) => {
    const guests = value.replace(/[,\s]/g, '')
    const ok = guests === '' || /^[1-9]\d{0,4}$/.test(guests)
    setGuestsError(!ok)
    if (ok && guests !== values.guests) onChange({ guests })
  }
  // attr=key:option,… : options of one detail are OR, different details AND (the API decides; this only builds the list).
  const pairs = values.attr ? values.attr.split(',').map((pair) => pair.split(':') as [string, string]) : []
  const has = (key: string, option: string) => pairs.some(([k, o]) => k === key && o === option)
  const toggleAttr = (key: string, option: string) => {
    const next = has(key, option) ? pairs.filter(([k, o]) => !(k === key && o === option)) : [...pairs, [key, option] as [string, string]]
    onChange({ attr: next.map(([k, o]) => `${k}:${o}`).join(',') })
  }
  const openOnWide = typeof window === 'undefined' || window.matchMedia('(min-width: 640px)').matches

  return (
    <div onKeyDown={onKeyDown}>
      {failed.length > 0 && (
        <div className="mb-3">
          <FormAlert error={toApiError(failed[0].error)} onRetry={() => failed.forEach((query) => void query.refetch())} />
        </div>
      )}
      {active && (
        <button
          type="button"
          onClick={() => onChange({ category: '', location: '', event: '', date: '', max_price: '', verified: '', packages: '', guests: '', attr: '' })}
          className="mb-1 min-h-11 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline"
        >
          Clear filters
        </button>
      )}
      <Section title="Category">
        <label htmlFor="filter-category" className="sr-only">Category</label>
        <select id="filter-category" value={values.category} disabled={locked.includes('category')} onChange={(e) => onChange({ category: e.target.value })} className={field}>
          <option value="">{categories.isPending ? 'Loading…' : 'All categories'}</option>
          {/* A category without suppliers would only give an empty page; one already in the address stays shown. */}
          {categories.data?.filter((c) => c.published_supplier_count > 0 || c.slug === values.category).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </Section>
      <Section title="Location">
        <label htmlFor="filter-location" className="sr-only">Location</label>
        <select id="filter-location" value={values.location} disabled={locked.includes('location')} onChange={(e) => onChange({ location: e.target.value })} className={field}>
          <option value="">{locations.isPending ? 'Loading…' : 'Anywhere in Negros'}</option>
          {locations.data?.map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}
        </select>
      </Section>
      <Section title="Event type">
        <label htmlFor="filter-event" className="sr-only">Event type</label>
        <select id="filter-event" value={values.event} onChange={(e) => onChange({ event: e.target.value })} className={field}>
          <option value="">{events.isPending ? 'Loading…' : 'Any event'}</option>
          {events.data?.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
      </Section>
      <Section title="Event date">
        <label htmlFor="filter-date" className="sr-only">Event date</label>
        <input id="filter-date" type="date" key={values.date} defaultValue={values.date} min={today} aria-describedby="filter-date-hint" onBlur={(e) => { if (e.target.value !== values.date && e.target.validity.valid) onChange({ date: e.target.value }) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} className={field} />
        <p id="filter-date-hint" className="mt-1 text-sm text-muted-foreground">Leaves out suppliers who said they cannot take this date. Ask the others whether they are free.</p>
      </Section>
      <Section title="Budget">
        <label htmlFor="filter-budget" className="sr-only">Price up to (₱)</label>
        <input
          key={values.max_price}
          id="filter-budget"
          inputMode="decimal"
          defaultValue={values.max_price}
          placeholder="Any budget"
          aria-invalid={budgetError || undefined}
          aria-describedby={budgetError ? 'filter-budget-error' : undefined}
          onBlur={(e) => applyBudget(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyBudget(e.currentTarget.value)
          }}
          className={field}
        />
        {budgetError && <p id="filter-budget-error" className="mt-1 text-sm text-destructive">Enter a number, e.g. 5000</p>}
        <p className="mt-1 text-xs text-muted-foreground">Compared with each supplier’s lowest package price. For menus that can be the price per head.</p>
      </Section>
      {category?.guest_filter && (
        <Section title="Guests">
          <label htmlFor="filter-guests" className="sr-only">Number of guests</label>
          <input
            key={values.guests}
            id="filter-guests"
            inputMode="numeric"
            defaultValue={values.guests}
            placeholder="Any number of guests"
            aria-invalid={guestsError || undefined}
            aria-describedby={guestsError ? 'filter-guests-error' : 'filter-guests-hint'}
            onBlur={(e) => applyGuests(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyGuests(e.currentTarget.value)
            }}
            className={field}
          />
          {guestsError
            ? <p id="filter-guests-error" className="mt-1 text-sm text-destructive">Enter a whole number, e.g. 150</p>
            : <p id="filter-guests-hint" className="mt-1 text-sm text-muted-foreground">Suppliers without guest numbers are listed after matches.</p>}
        </Section>
      )}
      {category && category.filters?.length > 0 && (
        <Section title={`${category.name} details`} open={openOnWide}>
          <p className="pb-2 text-sm text-muted-foreground">As stated by the supplier.</p>
          {category.filters.map((filter) => (
            <fieldset key={filter.key} className="pb-3">
              <legend className="pb-1 text-sm font-semibold">{filter.label}</legend>
              {(filter.value_type === 'boolean' ? [{ key: 'yes', label: filter.label }] : filter.options).map((option) => (
                <label key={option.key} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={has(filter.key, option.key)} disabled={!has(filter.key, option.key) && pairs.length >= 6} onChange={() => toggleAttr(filter.key, option.key)} className="size-4 accent-[var(--brand)]" />
                  {option.label}
                </label>
              ))}
            </fieldset>
          ))}
        </Section>
      )}
      <Section title="Packages">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={values.packages === '1'} onChange={(e) => onChange({ packages: e.target.checked ? '1' : '' })} className="size-4 accent-[var(--brand)]" />
          Suppliers with packages only
        </label>
      </Section>
      <Section title="Verified">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={values.verified === '1'} onChange={(e) => onChange({ verified: e.target.checked ? '1' : '' })} className="size-4 accent-[var(--brand)]" />
          Verified suppliers only
        </label>
      </Section>
      {/* Below lg the panel sits above the results and fills the screen, so the way to them stays in view. Home (nothing locked) has a fixed bar of links below it from sm; phones have the tab bar. */}
      <div className={cn('sticky z-10 bg-white py-3 lg:hidden', 'bottom-(--tab-bar)', locked.length === 0 && 'sm:bottom-11')}>
        <Button type="button" className="h-11 w-full" onClick={onClose}>Show results</Button>
      </div>
    </div>
  )
}

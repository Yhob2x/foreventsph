import { useQuery } from '@tanstack/react-query'
import { ChevronDownIcon } from 'dafyn'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

export type SidebarValues = { category: string; location: string; event: string; max_price: string; verified: string }
/** All discovery filters, Suppliers sort included. */
export type FilterValues = SidebarValues & { q: string; sort: 'relevance' | 'newest' | 'price_low' | 'price_high' }

const field = 'h-11 w-full rounded-lg border border-input bg-white px-3 text-base disabled:bg-muted disabled:text-muted-foreground'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className="group border-b border-border py-1">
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

  return (
    <div onKeyDown={onKeyDown}>
      {active && (
        <button
          type="button"
          onClick={() => onChange({ category: '', location: '', event: '', max_price: '', verified: '' })}
          className="mb-1 min-h-11 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline"
        >
          Clear filters
        </button>
      )}
      <Section title="Category">
        <label htmlFor="filter-category" className="sr-only">Category</label>
        <select id="filter-category" value={values.category} disabled={locked.includes('category')} onChange={(e) => onChange({ category: e.target.value })} className={field}>
          <option value="">All categories</option>
          {categories.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </Section>
      <Section title="Location">
        <label htmlFor="filter-location" className="sr-only">Location</label>
        <select id="filter-location" value={values.location} disabled={locked.includes('location')} onChange={(e) => onChange({ location: e.target.value })} className={field}>
          <option value="">Anywhere in Negros</option>
          {locations.data?.map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}
        </select>
      </Section>
      <Section title="Event type">
        <label htmlFor="filter-event" className="sr-only">Event type</label>
        <select id="filter-event" value={values.event} onChange={(e) => onChange({ event: e.target.value })} className={field}>
          <option value="">Any event</option>
          {events.data?.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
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
      </Section>
      <Section title="Verified">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={values.verified === '1'} onChange={(e) => onChange({ verified: e.target.checked ? '1' : '' })} className="size-4 accent-[var(--brand)]" />
          Verified suppliers only
        </label>
      </Section>
    </div>
  )
}

import { controlClass } from '@/components/ui/field-class'
import { useQuery } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { ChevronDownIcon } from 'dafyn'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { PriceRange } from '@/components/public/price-range'
import { toApiError } from '@/lib/api'
import { discoveryKeys, getCategory } from '@/lib/public/discovery'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { cn } from '@/lib/utils'

export type SidebarValues = { category: string; location: string; event: string; date: string; min_price: string; max_price: string; verified: string; packages: string; guests: string; attr: string }
/** All discovery filters, Suppliers sort included. */
export type FilterValues = SidebarValues & { q: string; sort: 'relevance' | 'newest' | 'price_low' | 'price_high' | 'most_viewed' }

const tick = 'size-5 shrink-0 cursor-pointer accent-brand disabled:cursor-not-allowed'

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
export function FilterSidebar({ values, locked = [], withDate = true, onChange, onClose }: {
  values: SidebarValues
  locked?: (keyof SidebarValues)[]
  /** False on the Suppliers tab: the date search above its list asks for the date already. */
  withDate?: boolean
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
  const [today] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))
  // Enter applies a typed value, and the field is made anew with it: the focus goes back to it.
  const entered = useRef('')
  const enter = (input: HTMLInputElement) => {
    entered.current = input.id
    input.blur()
    input.focus()
  }
  useEffect(() => {
    if (entered.current && document.activeElement === document.body) document.getElementById(entered.current)?.focus()
    entered.current = ''
  }, [values.date, values.guests])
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
          onClick={(event) => {
            // This button goes away with the filters.
            event.currentTarget.parentElement?.querySelector<HTMLElement>('select:not(:disabled)')?.focus({ preventScroll: true })
            onChange({ category: '', location: '', event: '', date: '', min_price: '', max_price: '', verified: '', packages: '', guests: '', attr: '' })
          }}
          className="mb-1 min-h-11 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline"
        >
          Clear filters
        </button>
      )}
      <Section title="Category">
        <label htmlFor="filter-category" className="sr-only">Category</label>
        <select id="filter-category" value={values.category} disabled={locked.includes('category')} onChange={(e) => onChange({ category: e.target.value })} className={controlClass}>
          <option value="">{categories.isPending ? 'Loading…' : 'All categories'}</option>
          {/* A category without suppliers would only give an empty page; one already in the address stays shown. */}
          {categories.data?.filter((c) => c.published_supplier_count > 0 || c.slug === values.category).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </Section>
      <Section title="Location">
        <label htmlFor="filter-location" className="sr-only">Location</label>
        <select id="filter-location" value={values.location} disabled={locked.includes('location')} onChange={(e) => onChange({ location: e.target.value })} className={controlClass}>
          <option value="">{locations.isPending ? 'Loading…' : 'Anywhere in Negros'}</option>
          {locations.data?.map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}
        </select>
      </Section>
      <Section title="Event type">
        <label htmlFor="filter-event" className="sr-only">Event type</label>
        <select id="filter-event" value={values.event} onChange={(e) => onChange({ event: e.target.value })} className={controlClass}>
          <option value="">{events.isPending ? 'Loading…' : 'Any event'}</option>
          {events.data?.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
      </Section>
      {withDate && (
        <Section title="Event date">
          <label htmlFor="filter-date" className="sr-only">Event date</label>
          <input id="filter-date" type="date" key={values.date} defaultValue={values.date} min={today} aria-describedby="filter-date-hint" onBlur={(e) => { if (e.target.value !== values.date && e.target.validity.valid) onChange({ date: e.target.value }) }} onKeyDown={(e) => { if (e.key === 'Enter') enter(e.currentTarget) }} className={controlClass} />
          <p id="filter-date-hint" className="mt-1 text-sm text-muted-foreground">Leaves out suppliers who said they are unavailable. The Suppliers tab shows who is available.</p>
        </Section>
      )}
      <Section title="Budget">
        <PriceRange min={values.min_price} max={values.max_price} onChange={onChange} />
        <p className="mt-1 text-xs text-muted-foreground">Compared with package prices. For menus that can be the price per head. Suppliers without prices stay in the list.</p>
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
              if (e.key === 'Enter') enter(e.currentTarget)
            }}
            className={controlClass}
          />
          {guestsError
            ? <p id="filter-guests-error" className="mt-1 field-error">Enter a whole number, e.g. 150</p>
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
                <label key={option.key} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" checked={has(filter.key, option.key)} disabled={!has(filter.key, option.key) && pairs.length >= 6} onChange={() => toggleAttr(filter.key, option.key)} className={tick} />
                  {option.label}
                </label>
              ))}
            </fieldset>
          ))}
        </Section>
      )}
      <Section title="Packages">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" checked={values.packages === '1'} onChange={(e) => onChange({ packages: e.target.checked ? '1' : '' })} className={tick} />
          Suppliers with packages only
        </label>
      </Section>
      <Section title="Verified">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" checked={values.verified === '1'} onChange={(e) => onChange({ verified: e.target.checked ? '1' : '' })} className={tick} />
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

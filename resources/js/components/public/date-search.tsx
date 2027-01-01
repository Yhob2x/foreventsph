import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { CalendarSearchIcon } from 'dafyn'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import type { DiscoveryState } from '@/hooks/use-discovery'
import { dayLabel, manilaToday } from '@/lib/availability'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

const field = 'h-11 w-full min-w-0 rounded-lg border border-input bg-white px-3 text-base font-normal outline-none focus:border-ring focus:ring-1 focus:ring-ring'

/** The choices for a date. Without one, only suppliers who said they are unavailable are left out (BR-097). */
const CHOICES = [
  ['', 'May be free'],
  ['available', 'Available'],
  ['limited', 'Limited'],
  ['all', 'All suppliers'],
] as const

/** The Suppliers tab starts with the date of the event (WP-9.50). Same address and filters as the Filter panel. */
export function DateSearch({ state }: { state: DiscoveryState }) {
  const { sidebarValues: values, filters, locked, setParams, withParams, href } = state
  const [today] = useState(manilaToday)
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const events = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const lists = [
    { name: 'category', label: 'Supplier', any: 'All categories', items: categories.data?.filter((item) => item.published_supplier_count > 0 || item.slug === values.category) },
    { name: 'location', label: 'Town', any: 'Anywhere in Negros', items: locations.data },
    { name: 'event', label: 'Event (optional)', any: 'Any event', items: events.data },
  ].filter(({ name }) => !(name in locked))
  const date = filters.date
  return (
    <section aria-labelledby="date-search-heading" className="mb-6 rounded-xl border border-border p-4 sm:p-5">
      <h3 id="date-search-heading" className="flex items-center gap-2 font-bold"><CalendarSearchIcon aria-hidden="true" className="size-5 text-brand" />Who is free on your date?</h3>
      {/* Filled in again when the address changes: the Filter panel and Back change it too. */}
      <form
        key={[values.date, values.category, values.location, values.event].join()}
        aria-label="Search by event date"
        className="mt-3 grid grid-cols-2 items-end gap-3 lg:flex"
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          setParams(withParams(Object.fromEntries(['date', ...lists.map(({ name }) => name)].map((name) => [name, String(form.get(name) ?? '')]))))
        }}
      >
        <label className="grid min-w-0 gap-1 text-sm font-semibold max-lg:col-span-2 lg:flex-1">Event date<input name="date" type="date" required min={today} defaultValue={date ?? ''} className={field} /></label>
        {lists.map(({ name, label, any, items }) => (
          <label key={name} className="grid min-w-0 gap-1 text-sm font-semibold last-of-type:max-lg:col-span-2 lg:flex-1">{label}
            {/* Anew once its own choices are there, so the chosen one shows; the rest of the form keeps what was typed. */}
            <select key={String(!!items)} name={name} defaultValue={values[name as 'category' | 'location' | 'event']} className={field}>
              <option value="">{items ? any : 'Loading…'}</option>
              {items?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
        ))}
        <Button type="submit" className="h-11 px-6 max-lg:col-span-2">Check date</Button>
      </form>
      {date && (
        <div className="mt-4 border-t border-border pt-4">
          <p role="status">Showing availability for <strong>{dayLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong></p>
          <nav aria-label="Availability" className="mt-2 flex flex-wrap gap-2">
            {CHOICES.map(([value, label]) => {
              const on = (filters.availability ?? '') === value
              return <Link key={value} href={href({ availability: value })} preserveScroll aria-current={on ? 'true' : undefined} className={chipClass(on)}>{label}</Link>
            })}
          </nav>
          <p className="mt-2 text-sm text-muted-foreground">Suppliers set this themselves. “Not confirmed” means they have not said yet, so ask them.</p>
        </div>
      )}
    </section>
  )
}

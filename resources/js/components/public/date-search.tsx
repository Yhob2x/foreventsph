import { controlClass } from '@/components/ui/field-class'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { CalendarSearchIcon } from 'dafyn'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import type { DiscoveryState } from '@/hooks/use-discovery'
import { dayLabel, manilaToday } from '@/lib/availability'
import { cn } from '@/lib/utils'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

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
    { name: 'category', label: 'Supplier', any: 'All categories', items: categories.data?.filter((item) => item.published_supplier_count > 0 || item.slug === values.category), failed: categories.isError },
    { name: 'location', label: 'Town', any: 'Anywhere in Negros', items: locations.data, failed: locations.isError },
    { name: 'event', label: 'Event (optional)', any: 'Any event', items: events.data, failed: events.isError },
  ].filter(({ name }) => !(name in locked))
  const date = filters.date
  // Phones: one button, so the first supplier is on the first screen. Open for a date in use, and for the link on Home.
  const [opened, setOpened] = useState(() => window.location.hash === '#date-search')
  const open = opened || !!date
  const address = [values.date, values.category, values.location, values.event].join()
  // The form is new after "Check date", so the focus goes to the answer instead of nowhere.
  const checked = useRef(false)
  const answer = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (checked.current) answer.current?.focus() // on a phone this also brings it on the screen
    checked.current = false
  }, [address])
  return (
    <>
    {!open && (
      <Button variant="outline" className="mb-4 h-11 w-full sm:hidden" aria-expanded={false} onClick={() => { setOpened(true); requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#date-search input')?.focus()) }}>
        <CalendarSearchIcon aria-hidden="true" className="size-4" />Who is free on your date?
      </Button>
    )}
    <section id="date-search" aria-labelledby="date-search-heading" className={cn('mb-6 rounded-xl border border-border p-4 sm:p-5', !open && 'max-sm:hidden')}>
      <h3 id="date-search-heading" className="flex items-center gap-2 font-bold"><CalendarSearchIcon aria-hidden="true" className="size-5 text-brand" />Who is free on your date?</h3>
      {/* Filled in again when the address changes: the Filter panel and Back change it too. */}
      <form
        key={address}
        aria-label="Search by event date"
        className="mt-3 grid grid-cols-2 items-end gap-3 lg:flex"
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          const typed = [...form.entries()].map(([name, value]) => [name, String(value)] as const)
          // Nothing changed: the address stays, so the effect above does not run.
          if (typed.every(([name, value]) => values[name as keyof typeof values] === value)) return answer.current?.focus()
          checked.current = true
          setParams(withParams(Object.fromEntries(typed)))
        }}
      >
        <label className="grid min-w-0 gap-2 text-sm font-semibold max-lg:col-span-2 lg:flex-1">Event date<input name="date" type="date" required min={today} defaultValue={date ?? ''} className={controlClass} /></label>
        {lists.map(({ name, label, any, items, failed }) => {
          const value = values[name as 'category' | 'location' | 'event']
          return (
          <label key={name} className={cn("grid min-w-0 gap-2 text-sm font-semibold last-of-type:max-lg:col-span-2 lg:flex-1", lists.length === 2 && 'max-lg:col-span-2')}>{label}
            {/* Anew once its own choices are there, so the chosen one shows; the rest of the form keeps what was typed. */}
            <select key={String(!!items)} name={name} defaultValue={value} className={controlClass}>
              {/* Without its choices the field keeps the one in use, so "Check date" never drops it. */}
              <option value={items ? '' : value}>{items ? any : !failed ? 'Loading…' : value ? value.replaceAll('-', ' ') : any}</option>
              {items?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
          )
        })}
        <Button type="submit" className="h-11 px-6 max-lg:col-span-2">Check date</Button>
      </form>
      {date && (
        <div className="mt-4 border-t border-border pt-4">
          <p role="status" ref={answer} tabIndex={-1} className="outline-none">Showing availability for <strong>{dayLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong></p>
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
    </>
  )
}

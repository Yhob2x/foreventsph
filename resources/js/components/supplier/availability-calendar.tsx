import { Optional } from '@/components/ui/label-text'
import { controlClass } from '@/components/ui/field-class'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRightIcon, MinusIcon, PlusIcon } from 'dafyn'
import { useRef, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { AVAILABILITY } from '@/components/availability-badge'
import { MonthCalendar } from '@/components/month-calendar'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { addDays, AVAILABILITY_STATUSES, datesBetween, dayLabel, DAYS_AHEAD, manilaToday, type AvailabilityStatus } from '@/lib/availability'
import { availabilityKey, bookDate, getAvailability, setAvailability, setEventsPerDay, type AvailabilityChange, type Business, type SupplierCalendarData } from '@/lib/supplier/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const SHORT = { available: 'Available', limited: 'Limited', unavailable: 'Unavailable' }

const monthOf = (date: string) => date.slice(0, 7)
/** Whether `status` promises more than the bookings of a date allow. */
const tooFree = (status: AvailabilityStatus, bookings: AvailabilityStatus = 'available') => AVAILABILITY_STATUSES.indexOf(status) < AVAILABILITY_STATUSES.indexOf(bookings)
const count = (n: number) => (n === 1 ? '1 date' : `${n} dates`)

/**
 * The supplier's own calendar (BR-097, WP-9.50). Everything is one step: choose dates, by pressing them or with "Choose
 * many dates", then press a status. One date saves at once; more than one asks first. A business that takes several events a
 * day counts its bookings per date (WP-9.51), and the status follows.
 */
export function AvailabilityCalendar({ business, locked }: { business: Business; locked: boolean }) {
  const client = useQueryClient()
  const key = availabilityKey(business.id)
  const query = useQuery({ queryKey: key, queryFn: () => getAvailability(business.id) })
  const [today] = useState(manilaToday)
  const last = addDays(today, DAYS_AHEAD)
  const [month, setMonth] = useState(monthOf(today))
  const [chosen, setChosen] = useState<string[]>([])
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [weekdays, setWeekdays] = useState(EVERY_DAY)
  const [note, setNote] = useState<string | null>(null)
  /** The bulk change that waits for a yes; `status: null` clears. */
  const [asking, setAsking] = useState<{ status: AvailabilityStatus | null } | null>(null)
  const [alsoBlocked, setAlsoBlocked] = useState(false)
  const choose = (dates: string[]) => {
    setChosen(dates)
    setNote(null)
    save.reset()
    book.reset()
  }
  const heading = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLElement>(null)
  const save = useMutation({
    mutationFn: ({ input }: { input: AvailabilityChange; /** Dates that really change: blocked and booked ones can stay. */ changed: number }) => setAvailability(business.id, input),
    onSuccess: (calendar, { input, changed }) => {
      client.setQueryData(key, calendar)
      const what = input.dates.length === 1 ? dayLabel(input.dates[0]) : count(changed)
      toast(input.status === null ? `Cleared: ${what}.` : `Saved as ${AVAILABILITY[input.status].label.toLowerCase()}: ${what}.`)
      setChosen([])
      setNote(null)
      heading.current?.focus({ preventScroll: true }) // the pressed button is gone
    },
    onSettled: () => setAsking(null),
  })
  const book = useMutation({
    mutationFn: (input: Parameters<typeof bookDate>[1]) => bookDate(business.id, input),
    onSuccess: (calendar: SupplierCalendarData) => {
      client.setQueryData(key, calendar)
      setNote(null)
    },
    // Full, or changed by someone else in the team: show what is true now.
    onError: () => void client.invalidateQueries({ queryKey: key }),
  })

  if (query.isPending) return <SkeletonPanel label="Loading your calendar…" lines={6} />
  if (!query.data) return <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />

  const perDay = query.data.events_per_day
  const days = new Map(query.data.dates.map((day) => [day.date, day]))
  const toggle = (date: string) => choose(chosen.includes(date) ? chosen.filter((other) => other !== date) : [...chosen, date].sort())
  const only = chosen.length === 1 ? chosen[0] : null
  const saved = only ? days.get(only) : undefined
  const marked = chosen.filter((date) => days.has(date))
  const noteText = note ?? saved?.private_notes ?? ''
  const noteChanged = note !== null && note.trim() !== (saved?.private_notes ?? '')
  const rangeEnd = to || from
  const inRange = from && from >= today && rangeEnd >= from && rangeEnd <= last ? datesBetween(from, rangeEnd, weekdays) : []
  const rangeProblem = from && to && to < from ? 'The last date is before the first date.' : from >= today && rangeEnd <= last && inRange.length === 0 ? 'None of the chosen days falls between these dates.' : ''

  const busy = save.isPending || book.isPending
  const bookings = saved?.bookings ?? 0

  const press = (status: AvailabilityStatus | null) => {
    if (busy) return
    book.reset() // an old problem with a booking is over
    if (only && (status || !saved?.bookings)) save.mutate({ input: { dates: [only], status, ...(status && noteChanged && { private_notes: noteText.trim() || null }) }, changed: 1 })
    else {
      setAlsoBlocked(false)
      setAsking({ status })
    }
  }
  /** In a change of many: dates whose bookings do not allow the new status, and dates marked unavailable by hand. */
  const held = asking?.status ? chosen.filter((date) => tooFree(asking.status!, days.get(date)?.from_bookings)) : []
  const blocked = chosen.filter((date) => days.get(date)?.status === 'unavailable' && !held.includes(date))
  const changeBookings = (change: 1 | -1) => {
    if (!only || busy || (change > 0 ? bookings >= (perDay ?? 0) : bookings === 0)) return
    save.reset()
    book.mutate({ date: only, change, ...(noteChanged && { private_notes: noteText.trim() || null }) })
  }
  const keeps = !!asking && asking.status !== null && asking.status !== 'unavailable' && blocked.length > 0
  const changes = asking?.status === null ? marked.length : chosen.length - held.length - (keeps && !alsoBlocked ? blocked.length : 0)

  return (
    <div className="grid gap-6">
      <MonthCalendar
        today={today}
        month={month}
        onMonth={setMonth}
        days={new Map(query.data.dates.map((day) => [day.date, { status: day.status, note: !!day.private_notes, count: perDay && day.bookings > 0 ? `${day.bookings}/${perDay}` : null }]))}
        chosen={chosen}
        emptyLabel="Not set"
        disabled={locked}
        onPress={toggle}
      />

      {!locked && (
        <section ref={panel} aria-labelledby="chosen-heading" className={cn('rounded-lg border border-border bg-white p-4 sm:p-5', chosen.length > 0 && 'sticky bottom-[calc(var(--tab-bar)+0.5rem)] z-10 shadow-sm')}>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h3 ref={heading} tabIndex={-1} id="chosen-heading" aria-live="polite" className="font-semibold outline-none">{only ? dayLabel(only, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : chosen.length > 0 ? `${count(chosen.length)} chosen` : 'Press a date to set it'}</h3>
            {chosen.length > 0 && <Button type="button" variant="ghost" className="h-11" onClick={() => choose([])}>Cancel</Button>}
          </div>
          {chosen.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">You can press several dates, then give them one status.</p> : (
            <>
              <div role="group" aria-label="Set to" className="mt-2 grid grid-cols-3 gap-2">
                {AVAILABILITY_STATUSES.map((status) => {
                  const { icon: Icon, tone } = AVAILABILITY[status]
                  return (
                    <button key={status} type="button" disabled={busy || (!!only && tooFree(status, saved?.from_bookings))} aria-pressed={saved?.status === status} onClick={() => press(status)} className={cn('flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-transparent px-1 py-1.5 text-sm font-semibold hover:border-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 aria-pressed:border-current sm:flex-row', tone)}>
                      <Icon aria-hidden="true" className="size-4 shrink-0" />{SHORT[status]}
                    </button>
                  )
                })}
              </div>
              {only && saved && saved.from_bookings !== 'available' && <p className="mt-2 text-sm text-muted-foreground">{saved.from_bookings === 'unavailable' ? 'This date is full. Take out a booking to open it again.' : 'One place is left, so this date cannot be Available.'}</p>}
              {only && perDay !== null && (
                <div role="group" aria-label="Bookings" className="mt-3 flex items-center justify-between gap-3">
                  <p aria-live="polite" className="text-sm"><span className="font-semibold">Bookings:</span> {bookings} of {perDay}</p>
                  {/* aria-disabled, not disabled: a disabled button loses the keyboard focus. */}
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="size-11 rounded-full p-0 aria-disabled:opacity-50" aria-label="Take out one booking" aria-disabled={busy || bookings === 0} onClick={() => changeBookings(-1)}><MinusIcon aria-hidden="true" /></Button>
                    <Button type="button" variant="outline" className="size-11 rounded-full p-0 aria-disabled:opacity-50" aria-label="Add one booking" aria-disabled={busy || bookings >= perDay} onClick={() => changeBookings(1)}><PlusIcon aria-hidden="true" /></Button>
                  </div>
                </div>
              )}
              {only && (
                // Closed until wanted: on a phone this panel lies over the calendar, and more dates must stay in reach.
                <details key={only} open={!!saved?.private_notes || note !== null} className="group mt-1">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-semibold">Private note<ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-open:rotate-90" /></summary>
                  <label htmlFor="availability-note" className="sr-only">Private note <Optional /></label>
                  <div className="mt-1 flex gap-2">
                    <input id="availability-note" maxLength={255} value={noteText} aria-describedby="availability-note-hint" onChange={(event) => setNote(event.target.value)} className={cn(controlClass, 'min-w-0 flex-1')} />
                    {saved && noteChanged && <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => press(saved.status)}>Save note</Button>}
                  </div>
                  <p id="availability-note-hint" className="mt-1 text-sm text-muted-foreground">{saved ? 'Only your team sees it.' : 'Only your team sees it. It is saved when you choose a status.'}</p>
                </details>
              )}
              {marked.length > 0 && <Button type="button" variant="ghost" className="mt-2 -ml-2 h-11" disabled={busy} onClick={() => press(null)}>{only ? 'Clear this date' : 'Clear these dates'}</Button>}
            </>
          )}
          {(save.isError || book.isError) && <div className="mt-3"><FormAlert error={withFieldMessage(save.error ?? book.error)} /></div>}
        </section>
      )}

      {!locked && (
        <details className="group rounded-lg border border-border px-4 sm:px-5">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between font-semibold">Choose many dates<ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-open:rotate-90" /></summary>
          <form className="grid gap-4 pb-5" onSubmit={(event) => { event.preventDefault(); if (inRange.length > 0) { choose([...new Set([...chosen, ...inRange])].sort()); setMonth(monthOf(inRange[0])); panel.current?.scrollIntoView?.({ block: 'center' }) } }}>
            <p className="text-sm text-muted-foreground">For example every weekend until December, or the whole of next month. You choose the status after this.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-semibold">First date<input type="date" required min={today} max={last} value={from} onChange={(event) => setFrom(event.target.value)} className={cn(controlClass, 'w-full font-normal')} /></label>
              <label className="grid gap-2 text-sm font-semibold">Last date<input type="date" min={from || today} max={last} value={to} onChange={(event) => setTo(event.target.value)} className={cn(controlClass, 'w-full font-normal')} /></label>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold">On these days</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {([['Every day', EVERY_DAY], ['Weekends', [0, 6]], ['Monday to Friday', [1, 2, 3, 4, 5]]] as const).map(([label, set]) => (
                  <button key={label} type="button" aria-pressed={set.length === weekdays.length && set.every((day) => weekdays.includes(day))} onClick={() => setWeekdays([...set])} className={chipClass(set.length === weekdays.length && set.every((day) => weekdays.includes(day)))}>{label}</button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4">
                {WEEKDAYS.map((name, day) => (
                  <label key={name} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" className="size-5 accent-brand" checked={weekdays.includes(day)} onChange={() => setWeekdays(weekdays.includes(day) ? weekdays.filter((other) => other !== day) : [...weekdays, day])} />{name}
                  </label>
                ))}
              </div>
            </fieldset>
            <p role="status" className="field-error empty:hidden">{rangeProblem}</p>
            <div><Button type="submit" variant="outline" className="h-11" disabled={inRange.length === 0}>{inRange.length > 0 ? `Choose ${count(inRange.length)}` : 'Choose dates'}</Button></div>
          </form>
        </details>
      )}

      {!locked && <EventsPerDay key={perDay} business={business} perDay={perDay} />}

      <Dialog open={asking !== null} onOpenChange={(open) => { if (!open && !save.isPending) setAsking(null) }}>
        <DialogContent className="sm:max-w-md" onCloseAutoFocus={(event) => { if (chosen.length > 0) return; event.preventDefault(); heading.current?.focus({ preventScroll: true }) }}>
          <DialogHeader>
            <DialogTitle>{asking?.status ? `Set ${count(changes)} to ${AVAILABILITY[asking.status].label.toLowerCase()}?` : `Clear ${count(changes)}?`}</DialogTitle>
            <DialogDescription>
              {only ? `${dayLabel(only)}. ` : chosen.length > 0 && `From ${dayLabel(chosen[0])} to ${dayLabel(chosen[chosen.length - 1])}. `}
              {asking?.status === null ? 'Back to “Not set”. Notes and bookings on them are deleted.' : asking?.status === 'unavailable' ? 'Customers who look for one of these dates no longer see you as free, and you get no leads for them.' : 'Customers who look for one of these dates see it at once.'}
            </DialogDescription>
          </DialogHeader>
          {held.length > 0 && <p className="text-sm">{held.length === 1 ? '1 date is' : `${held.length} dates are`} too booked for this and will not change.</p>}
          {keeps && (
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg bg-muted p-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={alsoBlocked} onChange={(event) => setAlsoBlocked(event.target.checked)} />
              <span>{blocked.length === 1 ? '1 of them is' : `${blocked.length} of them are`} marked unavailable and will stay that way. Tick this to change {blocked.length === 1 ? 'it' : 'them'} too.</span>
            </label>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11" disabled={save.isPending} onClick={() => setAsking(null)}>Cancel</Button>
            <Button type="button" className="h-11" disabled={save.isPending || changes === 0} onClick={() => asking && save.mutate({ input: { dates: chosen, status: asking.status, ...(keeps && !alsoBlocked && { keep_unavailable: true }) }, changed: changes })}>{save.isPending ? 'Saving…' : asking?.status === null ? 'Clear dates' : 'Save dates'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** For a business that takes several events a day (WP-9.51). Empty: it does not count, and sets every status by hand. */
function EventsPerDay({ business, perDay }: { business: Business; perDay: number | null }) {
  const client = useQueryClient()
  const [value, setValue] = useState(perDay === null ? '' : String(perDay))
  const save = useMutation({
    mutationFn: (next: number | null) => setEventsPerDay(business.id, next),
    onSuccess: (calendar) => {
      client.setQueryData(availabilityKey(business.id), calendar)
      toast(calendar.events_per_day === null ? 'Bookings are no longer counted.' : `Saved: up to ${calendar.events_per_day} a day.`)
    },
  })
  return (
    <details className="group rounded-lg border border-border px-4 sm:px-5">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 font-semibold">{perDay === null ? 'Do you take more than one event a day?' : `Events per day: up to ${perDay}`}<ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" /></summary>
      <form className="grid gap-4 pb-5" onSubmit={(event) => { event.preventDefault(); save.mutate(Number(value)) }}>
        <p className="text-sm text-muted-foreground">Say how many events you can take in one day. Then press a date and add each booking you get. With one place left the date shows as Limited, and when it is full as Unavailable. Customers never see the numbers.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-2 text-sm font-semibold">Events per day<input type="number" required min={1} max={100} inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} className={cn(controlClass, 'w-28 font-normal')} /></label>
          <Button type="submit" variant="outline" className="h-11" disabled={save.isPending || value === '' || Number(value) === perDay}>Save</Button>
          {perDay !== null && <Button type="button" variant="ghost" className="h-11" disabled={save.isPending} onClick={() => save.mutate(null)}>Stop counting</Button>}
        </div>
        {save.isError && <FormAlert error={withFieldMessage(save.error)} />}
      </form>
    </details>
  )
}

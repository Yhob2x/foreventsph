import { ChevronLeftIcon, ChevronRightIcon, NoteIcon } from 'dafyn'
import { useId } from 'react'
import { AVAILABILITY } from '@/components/availability-badge'
import { Button } from '@/components/ui/button'
import { addDays, AVAILABILITY_STATUSES, dayLabel, DAYS_AHEAD, weekday, type AvailabilityStatus } from '@/lib/availability'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = Array.from({ length: 12 }, (_, month) => dayLabel(`2027-${String(month + 1).padStart(2, '0')}-01`, { month: 'long' }))
const SHORT = { available: 'Available', limited: 'Limited', unavailable: 'Unavailable' }
const field = 'h-11 rounded-lg border border-input bg-white px-3 text-base font-semibold outline-none focus:border-ring focus:ring-1 focus:ring-ring'
const monthOf = (date: string) => date.slice(0, 7)

/** `note` and `count` ("3/5") are only ever known to the supplier. */
export type MonthDay = { status: AvailabilityStatus; note?: boolean; count?: string | null }

/** One month of availability, for the supplier's own calendar and the one on the public profile (BR-097, WP-9.51). */
export function MonthCalendar({ today, month, onMonth, days, chosen = [], emptyLabel, disabled, onPress }: {
  today: string
  /** YYYY-MM */
  month: string
  onMonth: (month: string) => void
  /** Without it the month is still loading: nothing is said about any date. */
  days?: Map<string, MonthDay>
  chosen?: string[]
  /** What a date without a status is called. */
  emptyLabel: string
  disabled?: boolean
  onPress: (date: string) => void
}) {
  const id = useId()
  const last = addDays(today, DAYS_AHEAD)
  const [year, number] = month.split('-').map(Number)
  const first = `${month}-01`
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const go = (y: number, m: number) => {
    const next = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 7)
    onMonth(next < monthOf(today) ? monthOf(today) : next > monthOf(last) ? monthOf(last) : next)
  }
  const years = Array.from({ length: Number(last.slice(0, 4)) - Number(today.slice(0, 4)) + 1 }, (_, i) => Number(today.slice(0, 4)) + i)

  return (
    <section aria-labelledby={`${id}-title`} aria-busy={!days} className="rounded-lg border border-border p-3 sm:p-6">
      <h3 id={`${id}-title`} className="sr-only" aria-live="polite">{dayLabel(first, { month: 'long', year: 'numeric' })}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="size-11 rounded-full p-0" aria-label="Previous month" disabled={month <= monthOf(today)} onClick={() => go(year, number - 1)}><ChevronLeftIcon aria-hidden="true" /></Button>
        <label className="sr-only" htmlFor={`${id}-month`}>Month</label>
        <select id={`${id}-month`} className={cn(field, 'min-w-0 flex-1 sm:flex-none')} value={number} onChange={(event) => go(year, Number(event.target.value))}>
          {MONTHS.map((name, index) => {
            const value = `${year}-${String(index + 1).padStart(2, '0')}`
            return <option key={name} value={index + 1} disabled={value < monthOf(today) || value > monthOf(last)}>{name}</option>
          })}
        </select>
        <label className="sr-only" htmlFor={`${id}-year`}>Year</label>
        <select id={`${id}-year`} className={field} value={year} onChange={(event) => go(Number(event.target.value), number)}>
          {years.map((value) => <option key={value}>{value}</option>)}
        </select>
        <Button type="button" variant="outline" className="size-11 rounded-full p-0" aria-label="Next month" disabled={month >= monthOf(last)} onClick={() => go(year, number + 1)}><ChevronRightIcon aria-hidden="true" /></Button>
        {month !== monthOf(today) && <Button type="button" variant="outline" className="h-11 w-full sm:w-auto" onClick={() => onMonth(monthOf(today))}>Today</Button>}
      </div>

      <ul aria-label="What the colors mean" className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {AVAILABILITY_STATUSES.map((status) => {
          const Icon = AVAILABILITY[status].icon
          return <li key={status} className="flex items-center gap-1.5"><span className={cn('flex size-5 items-center justify-center rounded', AVAILABILITY[status].tone)}><Icon aria-hidden="true" className="size-3.5" /></span>{AVAILABILITY[status].label}</li>
        })}
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-5 rounded border border-border" />{emptyLabel}</li>
      </ul>

      <div className={cn('mt-4 grid grid-cols-7 gap-1 sm:gap-2', !days && 'opacity-50')}>
        {WEEKDAYS.map((name) => <span key={name} aria-hidden="true" className="pb-1 text-center text-xs font-semibold text-muted-foreground sm:text-sm">{name}</span>)}
        {Array.from({ length }, (_, index) => {
          const date = addDays(first, index)
          const day = days?.get(date)
          const look = day && AVAILABILITY[day.status]
          const picked = chosen.includes(date)
          const off = date < today || date > last
          return (
            <button
              key={date}
              type="button"
              disabled={off || disabled || !days}
              aria-pressed={chosen.length > 0 ? picked : undefined}
              aria-current={date === today ? 'date' : undefined}
              aria-label={`${dayLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${look?.label ?? (!days ? 'loading' : off ? 'cannot be chosen' : emptyLabel)}${day?.count ? `, ${day.count.replace('/', ' of ')} booked` : ''}${day?.note ? ', has a note' : ''}`}
              style={index === 0 ? { gridColumnStart: weekday(first) + 1 } : undefined}
              onClick={() => onPress(date)}
              className={cn(
                'relative flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-20',
                look ? cn(look.tone, 'border-transparent') : 'border-border bg-white',
                off ? 'border-transparent text-muted-foreground' : !disabled && 'hover:border-foreground/40',
                picked && 'border-foreground ring-2 ring-foreground hover:border-foreground',
              )}
            >
              <span className={cn('flex size-6 items-center justify-center rounded-full font-semibold tabular-nums sm:text-base', date === today && 'bg-foreground text-white')}>{index + 1}</span>
              {/* A phone has room for one of them; the count says as much as the icon. */}
              {look && !day.count && <look.icon aria-hidden="true" className="size-4 sm:hidden" />}
              {day && <span aria-hidden="true" className="hidden text-xs font-semibold sm:block">{SHORT[day.status]}</span>}
              {day?.count && <span aria-hidden="true" className="text-xs leading-4 tabular-nums">{day.count}<span className="hidden lg:inline"> booked</span></span>}
              {day?.note && <NoteIcon aria-hidden="true" className="absolute top-0.5 right-0.5 size-2.5 sm:top-1 sm:right-1 sm:size-3.5" />}
            </button>
          )
        })}
      </div>
    </section>
  )
}

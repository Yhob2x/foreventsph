import { ChevronLeftIcon, ChevronRightIcon, NoteIcon } from 'dafyn'
import { useId } from 'react'
import { AVAILABILITY } from '@/components/availability-badge'
import { Button } from '@/components/ui/button'
import { addDays, AVAILABILITY_STATUSES, dayLabel, DAYS_AHEAD, weekday, type AvailabilityStatus } from '@/lib/availability'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = Array.from({ length: 12 }, (_, month) => dayLabel(`2027-${String(month + 1).padStart(2, '0')}-01`, { month: 'long' }))
/** Saturday and Sunday, when most events are. Blue: green, amber, red and grey already say something here. */
const weekend = (day: number) => day === 0 || day === 6
const SHORT = { available: 'Available', limited: 'Limited', unavailable: 'Unavailable' }
/** The month and year read as the title; on hover and focus they show that they can be changed. */
const field = 'field-sizing-content h-11 min-w-0 cursor-pointer rounded-lg border border-transparent bg-white px-2 text-lg font-semibold outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring sm:text-xl'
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

  const blanks = (key: string, count: number) => Array.from({ length: count }, (_, i) => <span key={`${key}${i}`} aria-hidden="true" className="bg-muted" />)

  return (
    <section aria-labelledby={`${id}-title`} aria-busy={!days}>
      <h3 id={`${id}-title`} className="sr-only" aria-live="polite">{dayLabel(first, { month: 'long', year: 'numeric' })}</h3>
      <div className="flex items-center gap-1">
        <label className="sr-only" htmlFor={`${id}-month`}>Month</label>
        <select id={`${id}-month`} className={cn(field, '-ml-2')} value={number} onChange={(event) => go(year, Number(event.target.value))}>
          {MONTHS.map((name, index) => {
            const value = `${year}-${String(index + 1).padStart(2, '0')}`
            return <option key={name} value={index + 1} disabled={value < monthOf(today) || value > monthOf(last)}>{name}</option>
          })}
        </select>
        <label className="sr-only" htmlFor={`${id}-year`}>Year</label>
        <select id={`${id}-year`} className={cn(field, 'shrink-0')} value={year} onChange={(event) => go(Number(event.target.value), number)}>
          {years.map((value) => <option key={value}>{value}</option>)}
        </select>
        <div className="ml-auto flex shrink-0 items-center sm:gap-1">
          {month !== monthOf(today) && <Button type="button" variant="ghost" className="h-11 px-4 max-sm:hidden" onClick={() => onMonth(monthOf(today))}>Today</Button>}
          <Button type="button" variant="ghost" className="size-11 rounded-full p-0" aria-label="Previous month" disabled={month <= monthOf(today)} onClick={() => go(year, number - 1)}><ChevronLeftIcon aria-hidden="true" className="size-5" /></Button>
          <Button type="button" variant="ghost" className="size-11 rounded-full p-0" aria-label="Next month" disabled={month >= monthOf(last)} onClick={() => go(year, number + 1)}><ChevronRightIcon aria-hidden="true" className="size-5" /></Button>
        </div>
      </div>

      {/* The lines are the ground showing through the gaps, so every cell needs its own white. */}
      <div className={cn('mt-2 grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border transition-opacity duration-150', !days && 'opacity-50')}>
        {WEEKDAYS.map((name, day) => <span key={name} aria-hidden="true" className={cn('py-2 text-center text-xs font-semibold sm:px-3 sm:text-left sm:text-sm', weekend(day) ? 'bg-sky-100 text-sky-800' : 'bg-white text-muted-foreground')}>{name}</span>)}
        {blanks('before', weekday(first))}
        {Array.from({ length }, (_, index) => {
          const date = addDays(first, index)
          const day = days?.get(date)
          const look = day && AVAILABILITY[day.status]
          const picked = chosen.includes(date)
          const off = date < today || date > last
          return (
            <div key={date} className="min-w-0 bg-white">
              <button
                type="button"
                disabled={off || disabled || !days}
                aria-pressed={chosen.length > 0 ? picked : undefined}
                aria-current={date === today ? 'date' : undefined}
                aria-label={`${dayLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${look?.label ?? (!days ? 'loading' : off ? 'cannot be chosen' : emptyLabel)}${day?.count ? `, ${day.count.replace('/', ' of ')} booked` : ''}${day?.note ? ', has a note' : ''}`}
                onClick={() => onPress(date)}
                className={cn(
                  'relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-sm transition-[background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:h-20 sm:items-start sm:justify-between sm:p-2',
                  look ? look.tone : !off && weekend(weekday(date)) && 'bg-sky-50',
                  off ? 'bg-muted font-normal text-muted-foreground' : 'font-semibold',
                  !off && !disabled && (look ? 'hover:inset-ring-2 hover:inset-ring-current/40' : weekend(weekday(date)) ? 'hover:bg-sky-100' : 'hover:bg-muted'),
                  picked && 'inset-ring-2 inset-ring-foreground hover:inset-ring-foreground',
                )}
              >
                <span className={cn('flex h-6 min-w-6 items-center justify-center rounded-full tabular-nums sm:text-base', date === today ? 'bg-brand text-white' : 'sm:min-w-0 sm:px-1', date !== today && !off && (weekend(weekday(date)) ? 'text-sky-800' : 'text-foreground'))}>{index + 1}</span>
                {/* A phone has room for one of them; the count says as much as the icon. */}
                {look && !day.count && <look.icon aria-hidden="true" className="size-4 sm:hidden" />}
                {look && <span aria-hidden="true" className="hidden max-w-full items-center gap-1 px-1 text-xs sm:flex"><look.icon className="size-3.5 shrink-0 max-lg:hidden" />{SHORT[day.status]}</span>}
                {day?.count && <span aria-hidden="true" className="text-xs leading-4 tabular-nums sm:absolute sm:top-3 sm:right-2">{day.count}</span>}
                {day?.note && <NoteIcon aria-hidden="true" className="absolute top-1 right-1 size-2.5 sm:top-auto sm:right-2 sm:bottom-2 sm:size-3.5" />}
              </button>
            </div>
          )
        })}
        {blanks('after', (7 - ((weekday(first) + length) % 7)) % 7)}
      </div>

      <ul aria-label="What the colors mean" className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-muted-foreground sm:flex sm:flex-wrap sm:gap-x-5">
        {AVAILABILITY_STATUSES.map((status) => {
          const Icon = AVAILABILITY[status].icon
          return <li key={status} className="flex items-center gap-2"><span className={cn('flex size-5 shrink-0 items-center justify-center rounded', AVAILABILITY[status].tone)}><Icon aria-hidden="true" className="size-3.5" /></span>{AVAILABILITY[status].label}</li>
        })}
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-5 shrink-0 rounded border border-border" />{emptyLabel}</li>
      </ul>
    </section>
  )
}

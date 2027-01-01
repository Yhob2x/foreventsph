/** What a supplier said about one date (BR-097). `not_set` means nothing was said: never show it as available. */
export const AVAILABILITY_STATUSES = ['available', 'limited', 'unavailable'] as const
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number]

/** As the server's SupplierAvailabilityDate::DAYS_AHEAD. */
export const DAYS_AHEAD = 730

const DAY = 86_400_000
const at = (date: string) => new Date(`${date}T00:00:00Z`)

/** Today in the Philippines, where every event date is meant. */
export const manilaToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })

export const addDays = (date: string, days: number) => new Date(at(date).getTime() + days * DAY).toISOString().slice(0, 10)

/** 0 is Sunday. */
export const weekday = (date: string) => at(date).getUTCDay()

/** A real day as YYYY-MM-DD; the round trip refuses 31 February. */
export const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)

export const dayLabel = (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-PH', { ...options, timeZone: 'UTC' }).format(at(date))

/** Every date from `from` to `to` that falls on one of `weekdays`. */
export function datesBetween(from: string, to: string, weekdays: number[]) {
  const dates: string[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) if (weekdays.includes(weekday(date))) dates.push(date)
  return dates
}

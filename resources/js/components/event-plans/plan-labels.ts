const some = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`

/** Days before the event in words: 0 "On the event day", 10 "10 days before", 21 "3 weeks before", 270 "9 months before". */
export function daysBeforeLabel(days: number): string {
  if (days === 0) return 'On the event day'
  const n = Math.abs(days)
  const length = n >= 60 ? some(Math.round(n / 30.4), 'month') : n >= 14 && n % 7 === 0 ? some(n / 7, 'week') : some(n, 'day')
  return `${length} ${days > 0 ? 'before' : 'after'}`
}

export const SETTING_LABEL = { indoor: 'Indoor', outdoor: 'Outdoor', both: 'Indoor and outdoor' } as const

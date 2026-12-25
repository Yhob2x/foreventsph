const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' })
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })

/** "20 Dec 2026" on the Manila calendar (UI_UX_GUIDELINES §16). Date-only values are Manila days. */
export function formatDate(value: string | null | undefined): string {
  return value ? DATE.format(new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value)) : '—'
}

/** "20 Dec 2026, 3:00 PM" in Manila time. */
export function formatDateTime(value: string | null | undefined): string {
  return value ? `${formatDate(value)}, ${TIME.format(new Date(value))}` : '—'
}

/** "pending_review" → "Pending review". */
export function humanize(value: string): string {
  const text = value.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A share between 0 and 1 as a percentage with at most one decimal. */
export const percent = (share: number | null) => share === null ? null : `${Math.round(share * 1000) / 10}%`

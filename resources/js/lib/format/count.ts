const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** Short count for cards, Behance style: 403, 1.3K, 4.1M (WP-2.3). */
export const compactCount = (n: number): string => compact.format(n)

/** The guest range the supplier entered for a package; null when they gave none. */
export function guestRange(min?: number | null, max?: number | null): string | null {
  const n = (value: number) => value.toLocaleString('en-PH')
  if (min && max) return min === max ? `For ${n(min)} guests` : `For ${n(min)} to ${n(max)} guests`
  if (max) return `For up to ${n(max)} guests`
  return min ? `For at least ${n(min)} guests` : null
}

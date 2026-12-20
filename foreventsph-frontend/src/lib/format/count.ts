const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** Short count for cards, Behance style: 403, 1.3K, 4.1M (WP-2.3). */
export const compactCount = (n: number): string => compact.format(n)

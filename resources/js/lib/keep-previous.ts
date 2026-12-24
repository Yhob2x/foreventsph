import type { QueryKey } from '@tanstack/react-query'

/**
 * `placeholderData` that keeps the last results on screen while the next page or period loads, only under the same key
 * prefix: after a switch of business, the other one's numbers must not show under this one's name.
 */
export const keepPreviousOf = (prefix: QueryKey) => <T,>(previous: T | undefined, query?: { queryKey: QueryKey }) =>
  prefix.every((part, index) => query?.queryKey[index] === part) ? previous : undefined

/** Nothing to show yet: the first load, or a new filter after an empty list (its "nothing here" would answer the old filter). */
export const isFirstLoad = (query: { isPending: boolean; isPlaceholderData: boolean; data?: { data: unknown[] } }) =>
  query.isPending || (query.isPlaceholderData && query.data?.data.length === 0)

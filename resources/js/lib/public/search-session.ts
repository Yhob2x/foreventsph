import type { SearchSuggestions } from '@/lib/public/search'

/**
 * What this browser remembers about searching (WP-9.8). Recent searches stay on the device and are never sent anywhere.
 * The last search's token goes with a profile visit or an inquiry, so search quality can be measured; it names the
 * search, not the person, and ends with the tab.
 */
const RECENT = 'foreventsph.recent-searches'
const LAST = 'foreventsph.last-search'
const MAX_RECENT = 5
const MAX_SHOWN = 200

function read<T>(storage: () => Storage, key: string, fallback: T): T {
  try {
    return JSON.parse(storage().getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback // storage switched off, or not ours
  }
}

function write(storage: () => Storage, key: string, value: unknown) {
  try {
    storage().setItem(key, JSON.stringify(value))
  } catch {
    // Searching works without it.
  }
}

type Supplier = SearchSuggestions['suppliers'][number]
/** Words that were searched, or a supplier opened from the suggestions. */
export type RecentSearch = string | Supplier

const isRecent = (item: unknown): item is RecentSearch =>
  typeof item === 'string' || (typeof (item as Supplier | null)?.slug === 'string' && typeof (item as Supplier).name === 'string')
const sameSearch = (a: RecentSearch, b: RecentSearch) =>
  typeof a === 'string' ? typeof b === 'string' && a.toLowerCase() === b.toLowerCase() : typeof b !== 'string' && a.slug === b.slug

export function recentSearches(): RecentSearch[] {
  const saved = read<unknown>(() => localStorage, RECENT, [])
  return Array.isArray(saved) ? saved.filter(isRecent).slice(0, MAX_RECENT) : []
}

const remember = (item: RecentSearch) =>
  write(() => localStorage, RECENT, [item, ...recentSearches().filter((other) => !sameSearch(other, item))].slice(0, MAX_RECENT))

export function rememberSearch(text: string) {
  const term = text.trim()
  if (term.length < 2) return
  remember(term)
}

export const rememberSupplier = (supplier: Supplier) => remember(supplier)

/** Puts the right spelling in the place of a misspelled recent search. A search that is not in the list is not added. */
export function correctRecentSearch(typed: string, right: string) {
  const recent = recentSearches()
  if (!recent.some((item) => sameSearch(item, typed))) return
  const fixed = recent.map((item) => (sameSearch(item, typed) ? right : item))
  write(() => localStorage, RECENT, fixed.filter((item, at) => fixed.findIndex((other) => sameSearch(other, item)) === at))
}

export const clearRecentSearches = () => write(() => localStorage, RECENT, [])

type LastSearch = { id: string; slugs: string[] }
const lastSearch = (): LastSearch | null => {
  const saved = read<Partial<LastSearch> | null>(() => sessionStorage, LAST, null)
  return typeof saved?.id === 'string' && Array.isArray(saved.slugs) ? { id: saved.id, slugs: saved.slugs } : null
}

/** The suppliers a search showed. More pages of the same search add to them. */
export function rememberResults(id: string, slugs: string[]) {
  const last = lastSearch()
  const before = last?.id === id ? last.slugs : []
  write(() => sessionStorage, LAST, { id, slugs: [...new Set([...before, ...slugs])].slice(0, MAX_SHOWN) })
}

/** The last search's token, when this supplier was among its results. */
export function searchTokenFor(slug: string): string | undefined {
  const last = lastSearch()
  return last?.slugs.includes(slug) ? last.id : undefined
}

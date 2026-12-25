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

export function recentSearches(): string[] {
  const saved = read<unknown>(() => localStorage, RECENT, [])
  return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string').slice(0, MAX_RECENT) : []
}

export function rememberSearch(text: string) {
  const term = text.trim()
  if (term.length < 2) return
  write(() => localStorage, RECENT, [term, ...recentSearches().filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, MAX_RECENT))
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

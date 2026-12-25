import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { usePageUrl, useSearchParams } from '@/hooks/use-search-params'
import type { PageMeta } from '@/lib/admin/review-api'

type Changes = Record<string, string>

/** Filters, page and open record of an admin list, kept in the URL so Back, reload and shared links work. */
export function useListParams() {
  const [params, setParams] = useSearchParams()
  const { pathname } = usePageUrl()
  const change = (changes: Changes, options?: { replace?: boolean }) => {
    // A decision that finishes after the admin left must not bring them back here.
    if (window.location.pathname !== pathname) return
    // From the address bar, not from the last render: a decision can finish after another filter was chosen.
    const next = new URLSearchParams(window.location.search)
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    if (next.toString() !== window.location.search.slice(1)) setParams(next, options)
  }
  return {
    params,
    page: Math.max(1, Math.trunc(Number(params.get('page'))) || 1),
    /** Opening a record or a page adds a history entry, so Back works. */
    change,
    /** A filter replaces the entry, starts at page 1 and closes the open record. */
    filter: (changes: Changes) => change({ page: '', open: '', ...changes }, { replace: true }),
  }
}

type QueuePage<T> = { data: T[]; meta: PageMeta }

/**
 * Takes a decided record out of the cached queue page, so the admin goes on without waiting for a reload.
 * `next` is the record below it, else the one above. Null when the record was not opened from this list.
 */
export function leaveQueue<T extends { id: string }>(client: QueryClient, key: QueryKey, id: string): { next?: T; left: number } | null {
  const page = client.getQueryData<QueuePage<T>>(key)
  const index = page?.data.findIndex((item) => item.id === id) ?? -1
  if (!page || index < 0) return null
  const data = page.data.filter((item) => item.id !== id)
  const left = Math.max(0, page.meta.total - 1)
  client.setQueryData(key, { ...page, data, meta: { ...page.meta, total: left } })
  return { next: data[index] ?? data[index - 1], left }
}

/** End of the message after a decision: what the admin sees now. */
export const nextInQueue = (next: string | undefined, left: number) =>
  next ? ` Next: ${next}.` : left === 0 ? ' Nothing else is waiting.' : ''

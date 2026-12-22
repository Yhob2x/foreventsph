import { router, usePage } from '@inertiajs/react'
import { useMemo } from 'react'

type ParamsInit = URLSearchParams | Record<string, string>

/** Path and query of the current Inertia page. */
export function usePageUrl() {
  const { url } = usePage()
  return useMemo(() => new URL(url, window.location.origin), [url])
}

/**
 * Query-string state of the current page (filters, tabs). Changing it is a client-side Inertia
 * visit: the URL and history update without a server round trip, and the page keeps its state.
 */
export function useSearchParams() {
  const { pathname, searchParams } = usePageUrl()
  const setParams = (next: ParamsInit, options: { replace?: boolean } = {}) => {
    const query = new URLSearchParams(next).toString()
    const visit = { url: `${pathname}${query ? `?${query}` : ''}`, preserveScroll: true, preserveState: true }
    if (options.replace) router.replace(visit)
    else router.push(visit)
  }
  return [searchParams, setParams] as const
}

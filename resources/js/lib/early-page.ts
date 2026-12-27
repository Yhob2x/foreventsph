import { router } from '@inertiajs/react'
import type { QueryClient } from '@tanstack/react-query'
import { discoveryKeys, getSupplier } from '@/lib/public/discovery'

/**
 * Pressing a link to a supplier asks for the page, its script and its data at the same time. Otherwise each waits for
 * the one before it, which on mobile data is most of the time the visitor waits.
 */
export function loadSupplierEarly(client: QueryClient) {
  return router.on('start', ({ detail: { visit } }) => {
    const slug = /^\/suppliers\/([^/]+)$/.exec(visit.url.pathname)?.[1]
    if (!slug || visit.method !== 'get' || visit.prefetch || visit.url.pathname === window.location.pathname) return
    // A failure shows when the page itself asks again.
    import('@/pages/public/supplier').catch(() => {})
    void client.prefetchQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug) })
  })
}

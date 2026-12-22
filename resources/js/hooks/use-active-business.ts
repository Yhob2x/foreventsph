import { usePage } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { useMe } from '@/hooks/use-me'

/**
 * The business being managed. One account may run several businesses (blueprint §3.1); the
 * choice lives in the `?business=` URL parameter and defaults to the first one.
 */
export function useActiveBusiness() {
  const { data: me } = useMe()
  const [params, setParams] = useSearchParams()
  const { slug } = usePage<{ slug?: string }>().props
  const businesses = me?.suppliers ?? []
  const requested = params.get('business')
  const active = businesses.find((business) => business.id === requested) ??
    businesses.find((business) => business.slug === slug) ??
    businesses[0] ??
    null

  const select = (id: string) => {
    const next = new URLSearchParams(params)
    next.set('business', id)
    setParams(next, { replace: true })
  }

  return { businesses, active, select }
}

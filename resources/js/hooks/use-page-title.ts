import { useEffect } from 'react'
import { useMarket } from '@/hooks/use-market'

const BRAND = 'foreventsPh'

/** Sets document.title as "<page> | foreventsPh", like the titles from the server (brand only on the home page). */
export function usePageTitle(page?: string) {
  const market = useMarket()
  useEffect(() => {
    document.title = page ? `${page} | ${BRAND}` : `${BRAND} | Event suppliers in ${market}`
  }, [page, market])
}

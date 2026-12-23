import { useEffect } from 'react'

const BRAND = 'foreventsPh'

/** Sets document.title as "<page> · foreventsPh" (brand only on the home page). */
export function usePageTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `${page} · ${BRAND}` : `${BRAND} — Event suppliers in City of Kabankalan`
  }, [page])
}

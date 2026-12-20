import { Navigate, useSearchParams } from 'react-router'

/** Explore lives on Home since WP-2.2b: old /explore links land on its Suppliers tab with their filters. */
export function ExploreRedirect() {
  const [params] = useSearchParams()
  return <Navigate replace to={`/?${new URLSearchParams([['view', 'suppliers'], ...params])}`} />
}

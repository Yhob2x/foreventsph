import { Navigate, Outlet, useLocation } from 'react-router'
import { useMe } from '@/hooks/use-me'

/**
 * Client-side gate for the supplier area. UX only: the API authorizes every request.
 */
export function RequireSupplier() {
  const { data: me, isPending, isError } = useMe()
  const location = useLocation()

  if (isPending) {
    return (
      <p role="status" aria-live="polite" className="mx-auto max-w-md px-4 py-16 text-muted-foreground">
        Loading your account…
      </p>
    )
  }

  if (isError) {
    return (
      <p role="alert" className="mx-auto max-w-md px-4 py-16">
        We could not load your account. Refresh the page to try again.
      </p>
    )
  }

  if (!me || !me.roles.includes('supplier')) {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/supplier/login?redirect=${redirect}`} replace />
  }

  return <Outlet />
}

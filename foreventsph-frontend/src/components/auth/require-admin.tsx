import { Navigate, Outlet, useLocation } from 'react-router'
import { useMe } from '@/hooks/use-me'
import { isAdmin } from '@/lib/auth/roles'

/** Client-side gate for /admin. UX only: the API authorizes every admin request. */
export function RequireAdmin() {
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

  if (!isAdmin(me)) {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/admin/login?redirect=${redirect}`} replace />
  }

  // MASTER_BLUEPRINT §13: admin features stay locked until two-factor sign-in is set up (the API enforces it too).
  if (me?.two_factor_setup_required && location.pathname !== '/admin/two-factor') {
    return <Navigate to="/admin/two-factor" replace />
  }

  return <Outlet />
}

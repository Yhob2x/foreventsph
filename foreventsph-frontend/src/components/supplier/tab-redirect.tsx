import { Navigate, useLocation } from 'react-router'
import { useActiveBusiness } from '@/hooks/use-active-business'

/** Old supplier addresses open the matching tab of the supplier's own profile. */
export function SupplierTabRedirect({ tab }: { tab: string }) {
  const { active } = useActiveBusiness()
  const { search } = useLocation()
  return <Navigate to={active ? `/supplier/${active.slug}/${tab}${search}` : '/supplier/profile'} replace />
}

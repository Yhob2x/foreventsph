import { useQuery, useQueryClient } from '@tanstack/react-query'
import { meQueryKey } from '@/lib/auth/api'
import { businessKey, entitlementsKey, getBusiness, getEntitlements, type Business } from '@/lib/supplier/api'

export function useBusiness(id: string | undefined) {
  return useQuery({ queryKey: businessKey(id ?? ''), queryFn: () => getBusiness(id!), enabled: !!id })
}

export function useEntitlements(id: string | undefined) {
  return useQuery({ queryKey: entitlementsKey(id ?? ''), queryFn: () => getEntitlements(id!), enabled: !!id })
}

/** After a save: show the server's version and refresh what depends on it. */
export function useBusinessSaved() {
  const queryClient = useQueryClient()
  return (business: Business) => {
    queryClient.setQueryData(businessKey(business.id), business)
    void queryClient.invalidateQueries({ queryKey: entitlementsKey(business.id) })
    void queryClient.invalidateQueries({ queryKey: meQueryKey })
  }
}

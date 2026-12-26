import { useQuery, useQueryClient } from '@tanstack/react-query'
import { meQueryKey } from '@/lib/auth/api'
import { attributesKey } from '@/lib/supplier/attributes-api'
import { businessKey, entitlementsKey, getBusiness, getEntitlements, type Business } from '@/lib/supplier/api'
import { supplierVerificationKey } from '@/lib/supplier/verification-api'

export function useBusiness(id: string | undefined) {
  return useQuery({
    queryKey: businessKey(id ?? ''),
    queryFn: () => getBusiness(id!),
    enabled: !!id,
    // Keep checking while a new logo or cover is still being processed, so it appears without a reload.
    refetchInterval: (query) => [query.state.data?.logo, query.state.data?.cover]
      .some((image) => image && image.processing_status !== 'ready' && image.processing_status !== 'failed') ? 2500 : false,
  })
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
    // A new name or Facebook link can send a verified business back to review (O-01).
    void queryClient.invalidateQueries({ queryKey: supplierVerificationKey(business.id) })
    // Category changes add or remove "Details for …" sections (WP-2.12).
    void queryClient.invalidateQueries({ queryKey: attributesKey(business.id) })
  }
}

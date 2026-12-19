import { useQuery } from '@tanstack/react-query'
import { fetchMe, meQueryKey } from '@/lib/auth/api'

/** The signed-in user (null for guests). Server state lives only in TanStack Query. */
export function useMe() {
  return useQuery({ queryKey: meQueryKey, queryFn: fetchMe, staleTime: 60_000 })
}

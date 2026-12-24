import { useQuery } from '@tanstack/react-query'
import { fetchMe, meQueryKey } from '@/lib/auth/api'

/** The signed-in user (null for guests). Checked again when the reader comes back to the tab: another tab may have signed out. */
export function useMe() {
  return useQuery({ queryKey: meQueryKey, queryFn: fetchMe, staleTime: 60_000, refetchOnWindowFocus: true })
}

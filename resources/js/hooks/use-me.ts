import { useQuery } from '@tanstack/react-query'
import { fetchMe, meQueryKey } from '@/lib/auth/api'

/** The signed-in user (null for guests). Checked on every return to the tab, however fresh: another tab may have signed out. */
export function useMe(options?: { retryOnMount?: boolean }) {
  return useQuery({ queryKey: meQueryKey, queryFn: fetchMe, staleTime: 60_000, refetchOnWindowFocus: 'always', ...options })
}

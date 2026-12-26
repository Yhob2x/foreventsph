import { hashKey, type Query, type QueryClient } from '@tanstack/react-query'
import { meQueryKey, type Me } from '@/lib/auth/api'
import { clearRecentSearches } from '@/lib/public/search-session'

const isMe = (query: Query) => query.queryHash === hashKey(meQueryKey)

/**
 * A session started or ended on this device: forget everything loaded for the previous user, then set who is signed in.
 * Requests still under way are cancelled first, so a late answer cannot bring their data back.
 */
export async function switchUser(queryClient: QueryClient, me: Me | null) {
  if (me === null) clearRecentSearches()
  await queryClient.cancelQueries()
  // `me` itself is updated, not removed: the header and open pages keep watching it.
  queryClient.removeQueries({ predicate: (query) => !isMe(query) })
  queryClient.setQueryData(meQueryKey, me)
}

/** Another tab can sign in someone else. Once `me` shows that, nothing loaded for the previous user stays on screen. */
export function watchUser(queryClient: QueryClient) {
  let current: string | null = null
  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success' || !isMe(event.query)) return
    const id = (event.query.state.data as Me | null)?.id ?? null
    const changed = current !== null && id !== current
    current = id
    if (changed) void queryClient.resetQueries({ predicate: (query) => !isMe(query) })
  })
}

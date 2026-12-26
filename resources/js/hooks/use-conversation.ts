import { useInfiniteQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect } from 'react'
import { toApiError } from '@/lib/api'
import { notificationsKey } from '@/lib/public/notifications'

type Page<M> = { messages: M[]; has_earlier: boolean }

/** A support ticket with its newest messages, and the older ones on request (WP-9.18). Looks for new messages every half minute. */
export function useConversation<M extends { id: string }, T extends Page<M>>(queryKey: QueryKey, load: (before?: string) => Promise<T & Page<M>>, onRead?: () => void) {
  const client = useQueryClient()
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.has_earlier ? last.messages[0]?.id : undefined),
    refetchInterval: 30_000,
  })
  const pages = query.data?.pages
  const newest = pages?.[0].messages.at(-1)?.id
  // Reading a ticket marks its notices read on the server, so the bell counts again.
  useEffect(() => {
    if (!newest) return
    void client.invalidateQueries({ queryKey: notificationsKey })
    onRead?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new message is on screen
  }, [client, newest])
  return {
    query,
    ticket: pages?.[0],
    messages: pages ? [...pages].reverse().flatMap((page) => page.messages) : [],
    earlier: query.hasNextPage ? { load: () => void query.fetchNextPage(), pending: query.isFetchingNextPage, error: query.isFetchNextPageError ? toApiError(query.error) : null } : undefined,
  }
}

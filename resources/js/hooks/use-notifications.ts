import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchUnreadCount, markAllNotificationsRead, markNotificationRead, notificationsKey, unreadCountKey } from '@/lib/public/notifications'

/** Unread count for the header bell: polled every minute, only while the tab is visible (WP-2.7). */
export function useUnreadCount(enabled: boolean) {
  return useQuery({ queryKey: unreadCountKey, queryFn: fetchUnreadCount, enabled, refetchInterval: 60_000, refetchIntervalInBackground: false })
}

/** Mark one (id) or all (null) as read, then refresh the list and the count. */
export function useMarkRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string | null) => (id ? markNotificationRead(id) : markAllNotificationsRead()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationsKey }),
  })
}

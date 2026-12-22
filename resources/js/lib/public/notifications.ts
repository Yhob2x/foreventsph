import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\MyNotificationController (WP-2.7). */
const notificationSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  // Relative in-app path, or null when the stored link was not one.
  link: z.string().nullable(),
  read_at: z.string().nullable(),
  created_at: z.string().nullable(),
})

const pageSchema = z.object({
  data: z.array(notificationSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type AppNotification = z.infer<typeof notificationSchema>
export type AppNotificationPage = z.infer<typeof pageSchema>

export const notificationsKey = ['me', 'notifications'] as const
export const unreadCountKey = [...notificationsKey, 'unread-count'] as const

export async function listNotifications(page: number): Promise<AppNotificationPage> {
  try {
    return pageSchema.parse((await api.get('/me/notifications', { params: { page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function fetchUnreadCount(): Promise<number> {
  try {
    return z.object({ data: z.object({ unread: z.number() }) }).parse((await api.get('/me/notifications/unread-count')).data).data.unread
  } catch (error) {
    throw toApiError(error)
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await api.post(`/me/notifications/${encodeURIComponent(id)}/read`)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function markAllNotificationsRead(): Promise<void> {
  try {
    await api.post('/me/notifications/read-all')
  } catch (error) {
    throw toApiError(error)
  }
}

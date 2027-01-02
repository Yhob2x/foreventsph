import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { EmptyState } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { AccountLayout } from '@/components/public/account-layout'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { useMarkRead } from '@/hooks/use-notifications'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDateTime } from '@/lib/admin/format'
import { toApiError } from '@/lib/api'
import type { AppNotification } from '@/lib/public/notifications'
import { listNotifications, notificationsKey } from '@/lib/public/notifications'
import { SkeletonRows, Updating } from '@/components/skeletons'

const formatWhen = (value: string | null) => value ? formatDateTime(value) : null

/** The signed-in user's in-app notifications, newest first, 20 a page (WP-2.7). */
export function AccountNotificationsPage() {
  usePageTitle('Notifications')
  const { data: me, isPending } = useMe()
  const [page, setPage] = useState(1)
  const list = useQuery({
    queryKey: [...notificationsKey, page],
    queryFn: () => listNotifications(page),
    enabled: !!me,
    placeholderData: keepPreviousData,
  })
  const markRead = useMarkRead()

  if (!me && !isPending) return <MeStatus />

  const result = list.data

  return (
    <AccountLayout current="/account/notifications">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-2 text-muted-foreground">Updates about your account on foreventsPh. Only you can see them. We email only the most important ones, so check back here.</p>
        </div>
        {result?.data.some((item) => !item.read_at) && (
          <Button variant="outline" className="h-11 px-5" disabled={markRead.isPending} onClick={() => markRead.mutate(null)}>Mark all as read</Button>
        )}
      </div>
      {list.isError && !result ? (
        <div className="mt-8"><FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} /></div>
      ) : !result ? (
        <div className="mt-8"><SkeletonRows label="Loading your notifications…" rows={5} action boxed={false} /></div>
      ) : result.data.length === 0 ? (
        <div className="mt-8"><EmptyState>You have no notifications yet.</EmptyState></div>
      ) : (
        <>
          <Updating busy={list.isPlaceholderData}>
          <ul className="mt-8 divide-y divide-border border-y border-border">
            {result.data.map((item) => <NotificationRow key={item.id} item={item} onRead={() => markRead.mutate(item.id)} />)}
          </ul>
          </Updating>
          {result.meta.last_page > 1 && (
            <nav aria-label="Notification pages" className="mt-6 flex items-center justify-between gap-4">
              <Button variant="outline" className="h-11 px-5" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span>
              <Button variant="outline" className="h-11 px-5" disabled={page >= result.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
    </AccountLayout>
  )
}

function NotificationRow({ item, onRead }: { item: AppNotification; onRead: () => void }) {
  const unread = !item.read_at
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-3 py-4">
      <div className="min-w-0 flex-1 max-sm:basis-full">
        <p className={unread ? 'font-semibold' : ''}>
          {unread && <span className="mr-2 rounded-full bg-brand-subtle px-2 text-xs font-semibold text-brand-strong">Unread</span>}
          {item.title}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>
        <p className="mt-1 text-xs text-muted-foreground">{formatWhen(item.created_at)}</p>
      </div>
      <div className="flex gap-2">
        {item.link && (
          <Button asChild variant="outline" className="h-11 px-4">
            <Link href={item.link} onClick={() => { if (unread) onRead() }}>Open</Link>
          </Button>
        )}
        {unread && <Button variant="ghost" className="h-11 px-4" onClick={onRead}>Mark as read</Button>}
      </div>
    </li>
  )
}

export default AccountNotificationsPage

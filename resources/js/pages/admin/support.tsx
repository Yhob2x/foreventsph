import { Link } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { rowButtonClass } from '@/components/admin/control-class'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { QueueSearch } from '@/components/admin/queue-search'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { SupportConversation } from '@/components/help/support-conversation'
import { SkeletonCards, SkeletonPanel, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDateTime } from '@/lib/admin/format'
import { publicationReviewUrl } from '@/lib/admin/review-api'
import { adminSupportKey, closeSupport, listSupport, listSupportMessages, replySupport, type SupportStatus, type SupportThread } from '@/lib/admin/support-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'
import { isFirstLoad } from '@/lib/keep-previous'
import { toast } from '@/lib/toast'

const STATUSES = [['waiting', 'Waiting'], ['answered', 'Answered'], ['closed', 'Closed']] as const satisfies (readonly [SupportStatus, string])[]

function Conversation({ thread, name }: { thread: SupportThread; name: string }) {
  const client = useQueryClient()
  const query = useQuery({ queryKey: [...adminSupportKey, 'messages', thread.id], queryFn: () => listSupportMessages(thread.id), refetchInterval: 30_000 })
  const refresh = () => client.invalidateQueries({ queryKey: adminSupportKey })
  const reply = useMutation({ mutationFn: (body: string) => replySupport(thread.id, body), onSuccess: () => toast(`Answer sent to ${name}.`), onSettled: refresh })
  const close = useMutation({ mutationFn: (seen: string) => closeSupport(thread.id, seen), onSuccess: () => toast(`Chat with ${name} closed.`), onSettled: refresh })
  if (query.isPending) return <SkeletonPanel label="Loading the chat…" lines={3} />
  if (!query.data) return <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  const newest = query.data.at(-1)
  const failed = reply.error ?? close.error
  return (
    <SupportConversation messages={query.data} side="admin" otherName={name} label="Your answer" pending={reply.isPending} error={failed ? toApiError(failed) : null}
      onSend={(body) => { close.reset(); return reply.mutateAsync(body) }}
      actions={thread.status !== 'closed' && newest && (
        <Button type="button" variant="outline" className="h-11 px-4" disabled={close.isPending || reply.isPending} onClick={() => { reply.reset(); close.mutate(newest.id) }}>{close.isPending ? 'Closing…' : 'Close chat'}</Button>
      )} />
  )
}

function ThreadCard({ thread }: { thread: SupportThread }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const name = thread.name ?? thread.email ?? 'Visitor'
  return (
    <li className="grid min-w-0 gap-3 rounded-lg border border-border p-4 text-sm sm:p-5">
      <div className="grid gap-1">
        <h2 className="text-base font-semibold break-words">{name}</h2>
        <p className="break-words text-muted-foreground">{thread.name ? thread.email : 'No account'} · {thread.last_message.created_at && formatDateTime(thread.last_message.created_at)}</p>
        {thread.businesses.map((business) => <Link key={business.id} href={publicationReviewUrl(business.id)} className="w-fit font-medium text-brand-strong underline">{business.name}</Link>)}
      </div>
      {!open && <p className="line-clamp-3 break-words whitespace-pre-line">{thread.last_message.from === 'admin' && <span className="font-medium">foreventsPh: </span>}{thread.last_message.body}</p>}
      <Button size="sm" variant="outline" className={`${rowButtonClass} w-fit`} aria-expanded={open} aria-controls={id} aria-label={`${open ? 'Hide' : 'Open'} chat with ${name}`} onClick={() => setOpen(!open)}>{open ? 'Hide chat' : 'Open chat'}</Button>
      <div id={id} hidden={!open}>{open && <Conversation thread={thread} name={name} />}</div>
    </li>
  )
}

/** Help chats (WP-9.15): questions from customers, suppliers and visitors. Waiting ones oldest first. */
export function AdminSupportPage() {
  usePageTitle('Support')
  const { params, page, change, filter } = useListParams()
  const status = STATUSES.find(([value]) => value === params.get('status'))?.[0] ?? 'waiting'
  const q = params.get('q') ?? ''
  // Without a search the key is the one of useAdminQueues, so the data is shared.
  const filters: Parameters<typeof listSupport> = q ? [status, page, q] : [status, page]
  const query = useQuery({ queryKey: [...adminSupportKey, 'list', ...filters], queryFn: () => listSupport(...filters), placeholderData: keepPreviousData })

  return (
    <AdminPage title="Support" intro="Questions people sent through Help. People read your answer in Help on the site. It also goes out by email once a mail provider is set up. A new message opens a closed chat again.">
      <StatusChips label="Status" value={status} options={STATUSES} onChange={(value) => filter({ status: value })} />
      <FilterBar>
        <FilterField label="Search by name or email">
          <QueueSearch value={q} onSearch={(text) => filter({ q: text })} />
        </FilterField>
      </FilterBar>
      {isFirstLoad(query) && <SkeletonCards label="Loading chats…" className="xl:grid-cols-2" lines={3} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>{q ? 'No chats with this status match that name or email.' : status === 'waiting' ? 'Nobody is waiting for an answer.' : 'No chats with this status.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <ul className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">{query.data.data.map((thread) => <ThreadCard key={thread.id} thread={thread} />)}</ul>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['chat', 'chats']} onPage={(next) => change({ page: String(next) })} />}
    </AdminPage>
  )
}

export default AdminSupportPage

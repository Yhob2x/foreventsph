import { Link } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon, LockIcon } from 'dafyn'
import { useId, useState, type ReactNode } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass } from '@/components/admin/control-class'
import { StatusPill } from '@/components/admin/status-badge'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { MessageForm } from '@/components/help/message-form'
import { MessageList } from '@/components/help/message-list'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useConversation } from '@/hooks/use-conversation'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDate, formatDateTime, humanize } from '@/lib/admin/format'
import { publicationReviewUrl } from '@/lib/admin/review-api'
import { adminSupportKey, getSupportTicket, noteSupport, replySupport, STATUS_LABEL, SUPPORT_PRIORITIES, updateSupport, USER_TYPE_LABEL, type SupportPriority, type SupportTicketDetail } from '@/lib/admin/support-api'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { adminFileUrl, isDone, SUPPORT_CATEGORIES, type SupportStatus } from '@/lib/support'
import { toast } from '@/lib/toast'

type Change = Parameters<typeof updateSupport>[1]
type Finish = 'resolved' | 'closed'
const MODES = [['reply', 'Reply'], ['note', 'Internal note']] as const
const FINISH: Record<Finish, { title: string; text: string; button: string }> = {
  resolved: { title: 'Mark as resolved?', text: 'The person is told, and can still open the ticket again with a message.', button: 'Mark as resolved' },
  closed: { title: 'Close this ticket?', text: 'The person is told, and cannot write in it any more. You can open it again.', button: 'Close ticket' },
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title} className="grid min-w-0 gap-3 rounded-lg border border-border p-4 text-sm"><h2 className="text-base font-semibold">{title}</h2>{children}</section>
}

const statusLabel = (value: string | null) => (value && value in STATUS_LABEL ? STATUS_LABEL[value as SupportStatus] : 'unknown')
/** One line of the history, after the name of who did it. */
function historyText({ action, from, to }: SupportTicketDetail['history'][number]): string {
  switch (action) {
    case 'support.opened': return 'sent the ticket'
    case 'support.replied': return 'answered'
    case 'support.note_added': return 'added an internal note'
    case 'support.file_downloaded': return 'downloaded a file'
    case 'support.status_changed': return `changed the status from ${statusLabel(from)} to ${statusLabel(to)}`
    case 'support.priority_changed': return `changed the priority from ${from ?? 'unknown'} to ${to ?? 'unknown'}`
    case 'support.assigned': return to ? `assigned the ticket to ${to}` : `took the ticket away from ${from ?? 'an admin'}`
    default: return humanize(action.replace('support.', '')).toLowerCase()
  }
}

function Controls({ ticket, seen }: { ticket: SupportTicketDetail; seen?: string }) {
  const client = useQueryClient()
  const { data: me } = useMe()
  const id = useId()
  const [asking, setAsking] = useState<Finish | null>(null)
  const update = useMutation({
    mutationFn: ({ change }: { change: Change; done: string }) => updateSupport(ticket.id, change),
    onSuccess: (_, { done }) => toast(done),
    onSettled: () => client.invalidateQueries({ queryKey: adminSupportKey }),
  })
  const setStatus = (status: SupportStatus) => update.mutate({ change: { status, seen }, done: `Status is now ${STATUS_LABEL[status]}.` })
  const can = (status: SupportStatus) => ticket.next_statuses.includes(status)
  const done = isDone(ticket.status)
  return (
    <Panel title="Manage">
      {!done && (
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-status`} className="font-medium">Status</label>
          <select id={`${id}-status`} value={ticket.status} disabled={update.isPending} onChange={(event) => setStatus(event.target.value as SupportStatus)} className={controlClass}>
            {[ticket.status, ...ticket.next_statuses.filter((status) => !isDone(status))].map((status) => <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}
          </select>
        </div>
      )}
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-priority`} className="font-medium">Priority</label>
        <select id={`${id}-priority`} value={ticket.priority} disabled={update.isPending} onChange={(event) => update.mutate({ change: { priority: event.target.value as SupportPriority }, done: `Priority is now ${event.target.value}.` })} className={controlClass}>
          {SUPPORT_PRIORITIES.map((priority) => <option key={priority} value={priority}>{humanize(priority)}</option>)}
        </select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-admin`} className="font-medium">Assigned to</label>
        <select id={`${id}-admin`} value={ticket.assigned_admin_id ?? ''} disabled={update.isPending} className={controlClass}
          onChange={(event) => update.mutate({ change: { assigned_admin: event.target.value || null }, done: event.target.value ? `Assigned to ${event.target.selectedOptions[0].text}.` : 'Nobody has this ticket now.' })}>
          <option value="">Nobody</option>
          {/* An admin who no longer works on support still shows as who has it. */}
          {ticket.assigned_admin_id && !ticket.assignees.some((admin) => admin.id === ticket.assigned_admin_id) && <option value={ticket.assigned_admin_id}>{ticket.assigned_admin}</option>}
          {ticket.assignees.map((admin) => <option key={admin.id} value={admin.id}>{admin.name}</option>)}
        </select>
        {me && ticket.assigned_admin_id !== me.id && ticket.assignees.some((admin) => admin.id === me.id) && (
          <Button variant="ghost" className="h-11 w-fit px-3" disabled={update.isPending} onClick={() => update.mutate({ change: { assigned_admin: me.id }, done: 'This ticket is yours now.' })}>Assign to me</Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {can('resolved') && <Button variant="outline" className="h-11" disabled={update.isPending} onClick={() => setAsking('resolved')}>Mark as resolved</Button>}
        {can('closed') && <Button variant="outline" className="h-11" disabled={update.isPending} onClick={() => setAsking('closed')}>Close ticket</Button>}
        {done && <Button variant="outline" className="h-11" disabled={update.isPending} onClick={() => setStatus('open')}>Open again</Button>}
      </div>
      <FormAlert error={update.isError ? withFieldMessage(update.error) : null} />
      {asking && (
        <ConfirmDialog open title={FINISH[asking].title} description={FINISH[asking].text} confirmLabel={FINISH[asking].button} isSafe={asking === 'resolved'} onClose={() => setAsking(null)}
          onConfirm={() => { setAsking(null); setStatus(asking) }} />
      )}
    </Panel>
  )
}

function Composer({ ticket, name }: { ticket: SupportTicketDetail; name: string }) {
  const client = useQueryClient()
  const [mode, setMode] = useState<(typeof MODES)[number][0]>('reply')
  const [then, setThen] = useState<'waiting_for_customer' | 'in_progress'>('waiting_for_customer')
  const refresh = () => client.invalidateQueries({ queryKey: adminSupportKey })
  const reply = useMutation({ mutationFn: ({ body, files }: { body: string; files: File[] }) => replySupport(ticket.id, body, files, then), onSuccess: () => toast(`Answer sent to ${name}.`), onSettled: refresh })
  const note = useMutation({ mutationFn: ({ body, files }: { body: string; files: File[] }) => noteSupport(ticket.id, body, files), onSuccess: () => toast('Internal note added.'), onSettled: refresh })
  return (
    <section aria-label="Write" className="grid gap-4 border-t border-border pt-5">
      <StatusChips label="What to write" value={mode} options={MODES} onChange={setMode} />
      {/* Two boxes, not one with a switch: text typed as a note can never go out as an answer. */}
      <div hidden={mode !== 'reply'}>
        {isDone(ticket.status) ? <p className="rounded-lg bg-muted p-4 text-sm">This ticket is {STATUS_LABEL[ticket.status].toLowerCase()}. Open it again to answer.</p> : (
          <MessageForm label={`Your answer to ${name}`} submitLabel="Send reply" withFiles={ticket.user_type !== 'visitor'} pending={reply.isPending} error={reply.isError ? withFieldMessage(reply.error) : null} onSend={(body, files) => reply.mutateAsync({ body, files })}
            actions={(
              <label className="flex items-center gap-2 text-sm">
                <span className="shrink-0 text-muted-foreground">Then</span>
                <select value={then} onChange={(event) => setThen(event.target.value as typeof then)} className={controlClass}>
                  <option value="waiting_for_customer">Wait for customer</option>
                  <option value="in_progress">Keep in progress</option>
                </select>
              </label>
            )} />
        )}
      </div>
      <div hidden={mode !== 'note'} className="rounded-lg border border-dashed border-warning bg-warning/5 p-4">
        <MessageForm label="Internal note" submitLabel="Add note" withFiles pending={note.isPending} error={note.isError ? withFieldMessage(note.error) : null} onSend={(body, files) => note.mutateAsync({ body, files })}>
          <p className="flex items-center gap-2 text-sm font-medium text-warning"><LockIcon aria-hidden="true" className="size-4 shrink-0" />Only admins see this. The person never does.</p>
        </MessageForm>
      </div>
    </section>
  )
}

/** One support ticket for an admin (WP-9.18): the conversation, who asks, and what was done. */
export function AdminSupportTicketPage({ id }: { id: string }) {
  const client = useQueryClient()
  const { query, ticket, messages, earlier } = useConversation([...adminSupportKey, 'ticket', id], (before) => getSupportTicket(id, before), () => void Promise.all(['list', 'stats'].map((part) => client.invalidateQueries({ queryKey: [...adminSupportKey, part] }))))
  usePageTitle(ticket?.subject ?? 'Support ticket')
  const back = <Link href="/admin/support" className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium hover:underline"><ArrowLeftIcon aria-hidden="true" className="size-4" />All tickets</Link>
  if (!ticket) {
    return (
      <AdminPage title="Support ticket">
        {back}
        {query.isError ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <SkeletonPanel label="Loading the ticket…" lines={8} />}
      </AdminPage>
    )
  }
  const { person } = ticket
  const name = ticket.name ?? 'Visitor'
  return (
    <AdminPage title={ticket.subject} actions={back} intro={(
      <span className="flex flex-wrap items-center gap-2">
        {ticket.number} · {SUPPORT_CATEGORIES[ticket.category].label} · {formatDateTime(ticket.created_at)}
        <StatusPill status={ticket.status} label={STATUS_LABEL[ticket.status]} />
        <StatusPill status={ticket.priority} label={`${humanize(ticket.priority)} priority`} />
      </span>
    )}>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-5">
          <MessageList messages={messages} side="admin" person={{ name, role: USER_TYPE_LABEL[ticket.user_type] }} fileUrl={(file) => adminFileUrl(id, file)} earlier={earlier} />
          <Composer ticket={ticket} name={name} />
        </div>
        <div className="grid min-w-0 gap-4">
          <Controls ticket={ticket} seen={messages.filter((message) => !message.is_internal_note).at(-1)?.id} />
          <Panel title={USER_TYPE_LABEL[ticket.user_type]}>
            <div className="grid gap-1 break-words">
              {person.name && <p className="font-medium">{person.name}</p>}
              <p className="text-muted-foreground">{person.email}</p>
              {person.id ? <p className="text-muted-foreground">{humanize(person.status ?? '')} account since {formatDate(person.joined_at)} · {person.tickets} {person.tickets === 1 ? 'ticket' : 'tickets'}</p> : <p className="text-muted-foreground">Asked without an account</p>}
            </div>
            {person.businesses.length > 0 && (
              <ul className="grid gap-2">
                {person.businesses.map((business) => <li key={business.id} className="flex flex-wrap items-center gap-2"><Link href={publicationReviewUrl(business.id)} className="font-medium text-brand-strong underline">{business.name}</Link><StatusPill status={business.status} /></li>)}
              </ul>
            )}
            {person.id && <Link href={`/admin/users?q=${person.id}`} className="w-fit font-medium text-brand-strong underline">Open account</Link>}
          </Panel>
          <Panel title="History">
            <ol className="grid max-h-80 gap-3 overflow-y-auto">
              {ticket.history.map((entry, index) => (
                <li key={index} className="break-words"><span className="font-medium">{entry.actor ?? 'Someone without an account'}</span> {historyText(entry)}<span className="block text-xs text-muted-foreground">{formatDateTime(entry.created_at)}</span></li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </AdminPage>
  )
}

export default AdminSupportTicketPage

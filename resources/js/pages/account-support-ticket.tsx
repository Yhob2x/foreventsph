import { Link } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon } from 'dafyn'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { MessageForm } from '@/components/help/message-form'
import { MessageList } from '@/components/help/message-list'
import { AccountLayout } from '@/components/public/account-layout'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useConversation } from '@/hooks/use-conversation'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDateTime } from '@/lib/admin/format'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { getMyTicket, MY_STATUS, myFileUrl, myTicketsKey, replyToTicket, SUPPORT_CATEGORIES } from '@/lib/support'
import { toast } from '@/lib/toast'

/** One support ticket of the signed-in person: the conversation, and a reply while it is not closed (WP-9.18). */
export function AccountSupportTicketPage({ id }: { id: string }) {
  const { data: me, isPending } = useMe()
  const client = useQueryClient()
  const { query, ticket, messages, earlier } = useConversation([...myTicketsKey, 'ticket', id], (before) => getMyTicket(id, before), () => void client.invalidateQueries({ queryKey: [...myTicketsKey, 'list'] }))
  usePageTitle(ticket?.subject ?? 'Support ticket')
  const resolved = ticket?.status === 'resolved'
  const send = useMutation({
    mutationFn: ({ body, files }: { body: string; files: File[] }) => replyToTicket(id, body, files, resolved),
    onSuccess: () => toast('Message sent.'),
    onSettled: () => client.invalidateQueries({ queryKey: myTicketsKey }),
  })
  if (!me && !isPending) return <MeStatus />

  return (
    <AccountLayout current="/account/support">
      <Link href="/account/support" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline"><ArrowLeftIcon aria-hidden="true" className="size-4" />All tickets</Link>
      {!ticket ? (
        <div className="mt-4">{query.isError ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <SkeletonPanel label="Loading your ticket…" lines={6} />}</div>
      ) : (
        <div className="mt-2 grid max-w-3xl grid-cols-1 gap-6">
          <header>
            <h1 className="text-2xl font-semibold tracking-tight break-words">{ticket.subject}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{ticket.number} · {SUPPORT_CATEGORIES[ticket.category].label} · Sent {formatDateTime(ticket.created_at)}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"><StatusPill status={ticket.status} label={MY_STATUS[ticket.status].label} /><p role="status">{MY_STATUS[ticket.status].text}</p></div>
          </header>
          <MessageList messages={messages} side="person" person={{ name: 'You' }} fileUrl={(file) => myFileUrl(id, file)} earlier={earlier} />
          {ticket.status === 'closed' ? (
            <div className="grid justify-items-start gap-3 rounded-lg bg-muted p-4 text-sm sm:p-5">
              <p>Do you need more help? Open a new ticket and mention {ticket.number}.</p>
              <Button asChild className="h-11 px-6"><Link href="/account/support/new">New support ticket</Link></Button>
            </div>
          ) : (
            <div className="border-t border-border pt-5">
              <MessageForm label={resolved ? 'Not solved? Tell us what is still wrong' : 'Your message'} submitLabel={resolved ? 'Send and open again' : 'Send message'} withFiles pending={send.isPending}
                error={send.isError ? withFieldMessage(send.error) : null} onSend={(body, files) => send.mutateAsync({ body, files })} />
            </div>
          )}
        </div>
      )}
    </AccountLayout>
  )
}

export default AccountSupportTicketPage

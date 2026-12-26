import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { LifebuoyIcon } from 'dafyn'
import { Pagination } from '@/components/admin/list-states'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { AccountLayout } from '@/components/public/account-layout'
import { SkeletonRows, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDateTime } from '@/lib/admin/format'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'
import { listMyTickets, MY_STATUS, myTicketsKey, SUPPORT_CATEGORIES, type MyTicket } from '@/lib/support'

/** Support of a signed-in customer or supplier (WP-9.18): their tickets, and a way to open one. */
export function AccountSupportPage() {
  usePageTitle('Support')
  const { data: me, isPending } = useMe()
  const { page, change } = useListParams()
  const list = useQuery({ queryKey: [...myTicketsKey, 'list', page], queryFn: () => listMyTickets(page), enabled: !!me, placeholderData: keepPreviousData, refetchInterval: 60_000 })
  if (!me && !isPending) return <MeStatus />
  const result = list.data
  const start = <Button asChild className="h-11 px-6"><Link href="/account/support/new">New support ticket</Link></Button>

  return (
    <AccountLayout current="/account/support">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Support</h1>
          <p className="mt-2 max-w-prose text-muted-foreground">Ask us about your account, a payment or a problem. Each ticket keeps its whole conversation. Only you and foreventsPh admins can read it.</p>
        </div>
        {!!result?.meta.total && start}
      </div>
      <div className="mt-8 grid gap-6">
        {list.isError && <FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} />}
        {!result ? !list.isError && <SkeletonRows label="Loading your tickets…" action boxed={false} /> : result.meta.total === 0 ? (
          <div className="grid justify-items-center gap-4 rounded-lg bg-muted px-5 py-10 text-center">
            <LifebuoyIcon aria-hidden="true" className="size-8 text-muted-foreground" />
            <p>You have no support tickets yet.</p>
            {start}
          </div>
        ) : (
          <>
            <Updating busy={list.isPlaceholderData}>
              <ul aria-label="Your support tickets" className="divide-y divide-border border-y border-border">{result.data.map((ticket) => <TicketRow key={ticket.id} ticket={ticket} />)}</ul>
            </Updating>
            <Pagination meta={result.meta} page={page} noun={['ticket', 'tickets']} onPage={(next) => change({ page: String(next) })} />
          </>
        )}
      </div>
    </AccountLayout>
  )
}

function TicketRow({ ticket }: { ticket: MyTicket }) {
  return (
    <li>
      <Link href={`/account/support/${ticket.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md py-4 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring sm:px-2">
        <span className="min-w-0 flex-1 max-sm:basis-full">
          <span className={`block break-words ${ticket.unread > 0 ? 'font-semibold' : 'font-medium'}`}>{ticket.subject}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{ticket.number} · {SUPPORT_CATEGORIES[ticket.category].label} · {formatDateTime(ticket.last_message_at)}</span>
        </span>
        {ticket.unread > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{ticket.unread === 1 ? 'New answer' : `${ticket.unread} new answers`}</span>}
        <StatusPill status={ticket.status} label={MY_STATUS[ticket.status].label} />
      </Link>
    </li>
  )
}

export default AccountSupportPage

import { Link } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { MY_PROPOSAL_STATUS } from '@/components/public/proposal-status'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { peso } from '@/lib/format/price'
import type { MyEventRequest } from '@/lib/public/event-requests'
import { cancelEventRequest, listMyEventRequests, myEventRequestsKey } from '@/lib/public/event-requests'
import { listMyProposals, myProposalsKey, type MyProposal } from '@/lib/public/proposals'

// "Shared" never claims a supplier read it; counts are real leads only (WP-3.1), declines a count only (WP-3.2).
const STATUS_LABEL: Record<Exclude<MyEventRequest['status'], 'open'>, string> = {
  draft: 'Draft',
  submitted: 'Request received',
  matching: 'Finding suppliers',
  closed: 'Closed',
  expired: 'Expired',
  cancelled: 'Cancelled',
}

const statusLabel = (request: MyEventRequest) =>
  request.status === 'open'
    ? `Shared with ${request.suppliers_found} ${request.suppliers_found === 1 ? 'supplier' : 'suppliers'}${request.suppliers_declined > 0 ? `, ${request.suppliers_declined} declined` : ''}`
    : STATUS_LABEL[request.status]

const formatDate = (value: string | null) =>
  value ? new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(new Date(value.length === 10 ? `${value}T00:00:00` : value)) : null

/** Proposals received for one request, grouped by requested service (WP-3.3). Drafts never appear. */
function RequestProposals({ requestId }: { requestId: string }) {
  const proposals = useQuery({ queryKey: myProposalsKey(requestId), queryFn: () => listMyProposals(requestId) })
  if (proposals.isError) return <p role="alert" className="mt-2 text-sm text-destructive">We could not load proposals for this request.</p>
  if (!proposals.data) return null
  if (proposals.data.length === 0) return <p className="mt-2 text-sm text-muted-foreground">No proposals yet.</p>
  const groups = new Map<string, MyProposal[]>()
  for (const proposal of proposals.data) {
    const name = proposal.category?.name ?? 'Other'
    groups.set(name, [...(groups.get(name) ?? []), proposal])
  }

  return (
    <div className="mt-3 grid gap-3">
      {[...groups].map(([category, items]) => (
        <section key={category} aria-label={`${category} proposals`}>
          <h3 className="text-sm font-semibold">{category} proposals</h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {items.map((proposal) => (
              <li key={proposal.id} className="rounded-lg border border-border p-3">
                <p className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">{proposal.supplier.name}{proposal.supplier.verified && <span className="ml-2 text-xs font-medium text-primary">Verified</span>}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{MY_PROPOSAL_STATUS[proposal.status]}</span>
                </p>
                <p className="mt-1 text-sm">{proposal.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{peso(proposal.total_amount)} · Valid until {formatDate(proposal.valid_until)}</p>
                <Link href={`/account/proposals/${proposal.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline">View proposal</Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** The signed-in customer's event requests, newest first (WP-2.5). */
export function AccountEventRequestsPage() {
  usePageTitle('Your event requests')
  const { data: me, isPending } = useMe()
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const isCustomer = !!me?.roles.includes('customer')
  const requests = useQuery({
    queryKey: [...myEventRequestsKey, page],
    queryFn: () => listMyEventRequests(page),
    enabled: isCustomer,
    placeholderData: keepPreviousData,
  })
  const cancel = useMutation({
    mutationFn: cancelEventRequest,
    onSuccess: () => void client.invalidateQueries({ queryKey: myEventRequestsKey }),
  })

  if (isPending) return <p role="status" className="mx-auto max-w-7xl px-4 py-16 text-muted-foreground">Loading…</p>
  if (!me) return null // the server sends guests to sign-in (auth middleware)

  const result = requests.data

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Event requests</h1>
          <p className="mt-2 text-muted-foreground">We share your event details with a few matching suppliers per service. They never see your name, phone or email.</p>
        </div>
        {isCustomer && <Button asChild className="h-11 px-6"><Link href="/account/event-requests/new">Plan an event</Link></Button>}
      </div>
      {cancel.isError && <div className="mt-6"><FormAlert error={toApiError(cancel.error)} /></div>}
      {!isCustomer ? (
        <p className="mt-8 text-muted-foreground">Event requests are for customer accounts.</p>
      ) : requests.isError ? (
        <p role="alert" className="mt-8 text-destructive">We could not load your requests. Please try again.</p>
      ) : !result ? (
        <p role="status" className="mt-8 text-muted-foreground">Loading your requests…</p>
      ) : result.data.length === 0 ? (
        <div className="mt-8 rounded-lg bg-muted p-8 text-center">
          <p>You haven't sent any event requests yet.</p>
        </div>
      ) : (
        <>
          <ul className="mt-8 divide-y divide-border border-y border-border">
            {result.data.map((request) => (
              <li key={request.id} className="flex flex-wrap items-start gap-4 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{[request.event_type?.name, formatDate(request.event_date)].filter(Boolean).join(' · ')}</p>
                  <p className="text-sm text-muted-foreground">
                    {[request.location?.name, `${request.guest_count} guests`, request.categories.map((item) => item.name).join(', ')].filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-sm text-muted-foreground">Sent {formatDate(request.created_at)}</p>
                  {request.can_cancel && request.unmatched_categories.length > 0 && (
                    <p className="mt-1 text-sm">We couldn't find a matching supplier for {request.unmatched_categories.join(' and ')} yet. Our team can see your request and may follow up.</p>
                  )}
                </div>
                <div className="flex max-w-full flex-wrap items-center gap-3">
                  <span className="rounded-full border border-border px-3 py-1 text-sm">{statusLabel(request)}</span>
                  {request.can_cancel && (
                    <Button variant="outline" className="h-11 px-4" disabled={cancel.isPending} onClick={() => { if (window.confirm('Cancel this event request? This can\'t be undone.')) cancel.mutate(request.id) }}>
                      Cancel request
                    </Button>
                  )}
                </div>
                {/* Full width below the row, so cards never squeeze beside the status and button. */}
                {request.suppliers_found > 0 && <div className="basis-full"><RequestProposals requestId={request.id} /></div>}
              </li>
            ))}
          </ul>
          {result.meta.last_page > 1 && (
            <nav aria-label="Request pages" className="mt-6 flex items-center justify-between gap-4">
              <Button variant="outline" className="h-11 px-5" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span>
              <Button variant="outline" className="h-11 px-5" disabled={page >= result.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}

export default AccountEventRequestsPage

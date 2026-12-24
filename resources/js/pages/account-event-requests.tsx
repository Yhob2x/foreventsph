import { Link } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { ProposalComparison } from '@/components/public/proposal-comparison'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import type { MyEventRequest } from '@/lib/public/event-requests'
import { cancelEventRequest, listMyEventRequests, myEventRequestsKey } from '@/lib/public/event-requests'
import { listMyProposals, myProposalsKey } from '@/lib/public/proposals'
import { SkeletonCards, SkeletonRows, Updating } from '@/components/skeletons'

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

/** Proposals received for one request, compared per requested service (WP-3.3, WP-3.4). Drafts never appear. */
function RequestProposals({ requestId, consent }: { requestId: string; consent: string | null | undefined }) {
  const proposals = useQuery({ queryKey: myProposalsKey(requestId), queryFn: () => listMyProposals(requestId) })
  if (proposals.isError && !proposals.data) return <div className="mt-2"><FormAlert error={toApiError(proposals.error)} onRetry={() => void proposals.refetch()} /></div>
  if (!proposals.data) return <div className="mt-3"><SkeletonCards label="Loading proposals…" count={1} /></div>
  if (proposals.data.length === 0) return <p className="mt-2 text-sm text-muted-foreground">No proposals yet.</p>

  return <ProposalComparison proposals={proposals.data} consent={consent} />
}

/** The signed-in customer's event requests, newest first (WP-2.5). `contactConsent` is the current share wording (WP-3.4). */
export function AccountEventRequestsPage({ contactConsent }: { contactConsent?: string | null }) {
  usePageTitle('Your event requests')
  const { data: me, isPending } = useMe()
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const isCustomer = !!me?.roles.includes('customer')
  const requests = useQuery({
    queryKey: [...myEventRequestsKey, page],
    queryFn: () => listMyEventRequests(page),
    enabled: isCustomer,
    placeholderData: keepPreviousData,
  })
  const cancel = useMutation({
    mutationFn: cancelEventRequest,
    onSettled: () => void client.invalidateQueries({ queryKey: myEventRequestsKey }),
  })

  if (!me && !isPending) return <MeStatus />

  const result = requests.data

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Event requests</h1>
          <p className="mt-2 text-muted-foreground">We share your event details with a few matching suppliers per service. They see your name, phone or email only if you accept a proposal or share your contact.</p>
        </div>
        {isCustomer && <Button asChild className="h-11 px-6"><Link href="/account/event-requests/new">Plan an event</Link></Button>}
      </div>
      {cancel.isError && <div className="mt-6"><FormAlert error={toApiError(cancel.error)} /></div>}
      {me && !isCustomer ? (
        <CustomerAccessNote me={me} returnTo="/account/event-requests" />
      ) : requests.isError && !result ? (
        <div className="mt-8"><FormAlert error={toApiError(requests.error)} onRetry={() => void requests.refetch()} /></div>
      ) : !result ? (
        <div className="mt-8"><SkeletonRows label="Loading your requests…" rows={4} action boxed={false} /></div>
      ) : result.data.length === 0 ? (
        <div className="mt-8 rounded-lg bg-muted p-8 text-center">
          <p>You haven't sent any event requests yet.</p>
        </div>
      ) : (
        <>
          <Updating busy={requests.isPlaceholderData}>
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
                    <Button variant="outline" className="h-11 px-4" disabled={cancel.isPending} onClick={() => setCancelling(request.id)}>
                      Cancel request
                    </Button>
                  )}
                </div>
                {/* Full width below the row, so cards never squeeze beside the status and button. */}
                {request.suppliers_found > 0 && <div className="min-w-0 basis-full"><RequestProposals requestId={request.id} consent={contactConsent} /></div>}
              </li>
            ))}
          </ul>
          </Updating>
          {result.meta.last_page > 1 && (
            <nav aria-label="Request pages" className="mt-6 flex items-center justify-between gap-4">
              <Button variant="outline" className="h-11 px-5" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span>
              <Button variant="outline" className="h-11 px-5" disabled={page >= result.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
      <ConfirmDialog
        open={cancelling !== null}
        title="Cancel this event request?"
        description="This can't be undone."
        confirmLabel="Yes, cancel the request"
        dismissLabel="Keep it"
        onConfirm={() => { if (cancelling) cancel.mutate(cancelling); setCancelling(null) }}
        onClose={() => setCancelling(null)}
      />
    </section>
  )
}

export default AccountEventRequestsPage

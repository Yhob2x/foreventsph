import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { ProposalComparison } from '@/components/public/proposal-comparison'
import { SkeletonCards } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import type { MyEventRequest } from '@/lib/public/event-requests'
import { listMyProposals, myProposalsKey, type MyProposal } from '@/lib/public/proposals'

type Extra = (proposal: MyProposal) => ReactNode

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
function RequestProposals({ requestId, consent, extra }: { requestId: string; consent: string | null | undefined; extra?: Extra }) {
  const proposals = useQuery({ queryKey: myProposalsKey(requestId), queryFn: () => listMyProposals(requestId) })
  if (proposals.isError && !proposals.data) return <div className="mt-2"><FormAlert error={toApiError(proposals.error)} onRetry={() => void proposals.refetch()} /></div>
  if (!proposals.data) return <div className="mt-3"><SkeletonCards label="Loading proposals…" count={1} /></div>
  if (proposals.data.length === 0) return <p className="mt-2 text-sm text-muted-foreground">No proposals yet.</p>

  return <ProposalComparison proposals={proposals.data} consent={consent} extra={extra} />
}

/** One of the customer's event requests with its proposals: on the requests page, and in the plan it was sent from. */
export function EventRequestItem({ request, consent, busy, onCancel, extra }: { request: MyEventRequest; consent: string | null | undefined; busy: boolean; onCancel: () => void; extra?: Extra }) {
  return (
    <li className="flex flex-wrap items-start gap-4 py-4">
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
          <Button variant="outline" className="h-11 px-4" disabled={busy} onClick={onCancel}>
            Cancel request
          </Button>
        )}
      </div>
      {/* Full width below the row, so cards never squeeze beside the status and button. */}
      {request.suppliers_found > 0 && <div className="min-w-0 basis-full"><RequestProposals requestId={request.id} consent={consent} extra={extra} /></div>}
    </li>
  )
}

import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { ProposalComparison } from '@/components/public/proposal-comparison'
import { SkeletonCards } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/admin/format'
import { withTime } from '@/lib/format/time'
import { toApiError } from '@/lib/api'
import { closeApplications, myEventRequestsKey, type MyEventRequest } from '@/lib/public/event-requests'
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
    ? [
      (request.suppliers_found > 0 || request.applications === 0) && `Shared with ${request.suppliers_found} ${request.suppliers_found === 1 ? 'supplier' : 'suppliers'}`,
      request.suppliers_declined > 0 && `${request.suppliers_declined} declined`,
      request.applications > 0 && (request.suppliers_found > 0 ? `${request.applications} applied` : `${request.applications} ${request.applications === 1 ? 'supplier' : 'suppliers'} applied`),
    ].filter(Boolean).join(', ')
    : STATUS_LABEL[request.status]

const dateOrNull = (value: string | null) => value ? formatDate(value) : null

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
  const client = useQueryClient()
  const [stopping, setStopping] = useState(false)
  const stop = useMutation({ mutationFn: () => closeApplications(request.id), onSettled: () => void client.invalidateQueries({ queryKey: myEventRequestsKey }) })

  return (
    <li className="flex flex-wrap items-start gap-4 py-4">
      <div className="min-w-0 basis-full sm:flex-1">
        <p className="font-semibold">{[request.event_type?.name, withTime(dateOrNull(request.event_date), request.event_time)].filter(Boolean).join(' · ')}</p>
        <p className="text-sm text-muted-foreground">
          {[request.location?.name, `${request.guest_count} guests`, request.categories.map((item) => item.name).join(', ')].filter(Boolean).join(' · ')}
        </p>
        <p className="text-sm text-muted-foreground">Sent {formatDate(request.created_at)}</p>
        {request.can_cancel && request.unmatched_categories.length > 0 && (
          <p className="mt-1 text-sm">We couldn't find a matching supplier for {request.unmatched_categories.join(' and ')} yet. Our team can see your request and may follow up. <Link href="/?view=suppliers" className="font-semibold text-brand-strong underline">Look for suppliers yourself</Link></p>
        )}
        {request.can_cancel && request.declined_categories.length > 0 && (
          <p className="mt-1 text-sm">Every supplier we asked for {request.declined_categories.join(' and ')} declined. Our team can see your request and may follow up. <Link href="/?view=suppliers" className="font-semibold text-brand-strong underline">Look for suppliers yourself</Link></p>
        )}
        {request.open_to_applications && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm">
            Other verified suppliers can apply.
            <button type="button" disabled={stop.isPending} onClick={() => setStopping(true)} className="min-h-11 font-semibold text-brand-strong underline">Stop applications</button>
          </p>
        )}
        {stop.isError && <FormAlert error={toApiError(stop.error)} />}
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
      {request.suppliers_found + request.applications > 0 && <div className="min-w-0 basis-full"><RequestProposals requestId={request.id} consent={consent} extra={extra} /></div>}
      <ConfirmDialog open={stopping} isSafe title="Stop new applications?" description="Offers you already have stay. You can't turn this on again for this request." confirmLabel="Stop applications" dismissLabel="Keep it open"
        onConfirm={() => { setStopping(false); stop.mutate() }} onClose={() => setStopping(false)} />
    </li>
  )
}

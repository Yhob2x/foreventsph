import { Link } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MailOpenIcon } from 'dafyn'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { Pagination } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { planDate } from '@/components/planner/plan-text'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { EventRequestItem } from '@/components/public/event-request-item'
import { SkeletonRows } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { toApiError } from '@/lib/api'
import { addPlanItem, addPlanSupplier, updatePlanItem, updatePlanSupplier } from '@/lib/event-plans'
import { cancelEventRequest, listMyEventRequests, myEventRequestsKey } from '@/lib/public/event-requests'
import type { MyProposal } from '@/lib/public/proposals'

/**
 * Requests sent from this plan and the proposals they got (WP-6.6): the marketplace's own requests and comparison.
 * Each planner sees only what they sent, because accepting shares that person's own contact.
 */
export function ProposalsTab({ plan, change, contactConsent }: PlanTabProps) {
  const client = useQueryClient()
  const { data: me } = useMe()
  const [page, setPage] = useState(1)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const isCustomer = !!me?.roles.includes('customer')
  const requests = useQuery({ queryKey: [...myEventRequestsKey, 'plan', plan.id, page], queryFn: () => listMyEventRequests(page, plan.id), enabled: isCustomer, placeholderData: keepPreviousData })
  const cancel = useMutation({ mutationFn: cancelEventRequest, onSettled: () => void client.invalidateQueries({ queryKey: myEventRequestsKey }) })
  const ask = `/account/event-requests/new?plan=${plan.id}`

  const keep = (proposal: MyProposal) => {
    const { name, slug } = proposal.supplier
    const accepted = proposal.status === 'accepted'
    let priced = true
    return change.apply(async () => {
      const inPlan = plan.suppliers.some((row) => row.supplier?.slug === slug)
      const current = inPlan ? plan : await addPlanSupplier(plan.id, { supplier: slug, category: proposal.category?.slug })
      if (accepted) {
        // The price goes first: "selected" takes the button away, so a price that failed can still be saved again.
        const line = current.budget.items.find((item) => item.supplier_category && item.supplier_category.slug === proposal.category?.slug)
        // A price someone already wrote there is left alone.
        priced = !line?.quoted_amount || Number(line.quoted_amount) === Number(proposal.total_amount)
        if (!line) await addPlanItem(plan.id, 'budget-items', { name: proposal.category?.name ?? proposal.title, supplier_category: proposal.category?.slug ?? null, quoted_amount: proposal.total_amount })
        else if (!line.quoted_amount) await updatePlanItem(plan.id, 'budget-items', line.id, { quoted_amount: proposal.total_amount })
      }
      return updatePlanSupplier(plan.id, current.suppliers.find((row) => row.supplier?.slug === slug)!.id, { status: accepted ? 'selected' : 'quoted' })
    }, () => !accepted ? `${name} is in your plan as quoted.` : priced ? `${name} is selected in your plan, with the price in your budget.` : `${name} is selected in your plan. Your budget keeps the price that was already there.`)
  }

  /** Already there and further along: nothing to save. */
  const saveButton = (proposal: MyProposal) => {
    const row = plan.suppliers.find((entry) => entry.supplier?.slug === proposal.supplier.slug)
    if (row && (row.status === 'selected' || (row.status === 'quoted' && proposal.status !== 'accepted'))) return <p className="text-sm text-muted-foreground">In your plan</p>
    if (!proposal.supplier.listed) return null
    return <Button type="button" variant="outline" className="h-11" disabled={change.busy} onClick={() => void keep(proposal)}>Save to plan{' '}<span className="sr-only">{proposal.supplier.name}</span></Button>
  }

  return (
    <div>
      <TabHeader title="Proposals" text="Send one request and a few matching suppliers per service can answer with a price. You see only the requests you sent yourself. A proposal is an offer, not a booking.">
        {isCustomer && <Button asChild size="lg"><Link href={ask}>Ask for proposals</Link></Button>}
      </TabHeader>
      {me && !isCustomer ? <CustomerAccessNote me={me} returnTo={`/account/plans/${plan.id}/proposals`} />
        : requests.isError && !requests.data ? <div className="mt-6"><FormAlert error={toApiError(requests.error)} onRetry={() => void requests.refetch()} /></div>
          : !requests.data ? <div className="mt-6"><SkeletonRows label="Loading your requests…" rows={2} action boxed={false} /></div>
            : requests.data.data.length === 0 ? <Empty icon={MailOpenIcon}><p>You have not asked for proposals from this plan.</p><p className="mt-1 text-sm text-muted-foreground">Suppliers see your event details, not your name, phone or email.</p></Empty> : <>
              {cancel.isError && <div className="mt-4"><FormAlert error={toApiError(cancel.error)} /></div>}
              <ul className="mt-6 divide-y divide-border border-y border-border">
                {requests.data.data.map((request) => <EventRequestItem key={request.id} request={request} consent={contactConsent} busy={cancel.isPending} onCancel={() => setCancelling(request.id)} extra={saveButton} />)}
              </ul>
              {plan.event_date && requests.data.data.some((request) => request.event_date && request.event_date !== plan.event_date && request.can_cancel) && (
                <p className="mt-4 text-sm font-semibold">Your event is now on {planDate(plan.event_date, 'long')}. A request keeps the date you sent it with: tell the suppliers, or cancel it and ask again.</p>
              )}
              <div className="mt-4"><Pagination meta={requests.data.meta} page={page} noun={['request', 'requests']} onPage={setPage} /></div>
            </>}
      <ConfirmDialog open={cancelling !== null} title="Cancel this event request?" description="This can't be undone." confirmLabel="Yes, cancel the request" dismissLabel="Keep it"
        onConfirm={() => { if (cancelling) cancel.mutate(cancelling); setCancelling(null) }} onClose={() => setCancelling(null)} />
    </div>
  )
}

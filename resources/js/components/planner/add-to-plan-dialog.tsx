import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { planDate } from '@/components/planner/plan-text'
import { Loading, SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { addPlanItem, addPlanSupplier, eventPlanKeys, listMyPlans, type Plan, type PlanSummary } from '@/lib/event-plans'

export type AddToPlanTarget = { supplier: { slug: string; name: string }; /** The portfolio item: it goes to the plan's inspiration instead. */ photo?: string }

/** Keeps a supplier or a photo in one of the plans the person can change. Nobody is contacted. */
export function AddToPlanDialog({ target, replace, onClose }: { target: AddToPlanTarget; /** Inside the photo viewer, which has its own history entry. */ replace?: boolean; onClose: () => void }) {
  const client = useQueryClient()
  // shortcut: the 20 plans changed last (one page), add paging when people really plan more events at once
  const plans = useQuery({ queryKey: eventPlanKeys.list(1), queryFn: () => listMyPlans(1) })
  const [added, setAdded] = useState<PlanSummary | null>(null)
  const { photo, supplier } = target
  const add = useMutation({
    mutationFn: (plan: PlanSummary) => photo ? addPlanItem(plan.id, 'inspirations', { photo }) : addPlanSupplier(plan.id, { supplier: supplier.slug }),
    onMutate: () => setAdded(null),
    onSuccess: (plan, summary) => {
      client.setQueryData(eventPlanKeys.plan(plan.id), (old: Plan | undefined) => old && plan)
      void client.invalidateQueries({ queryKey: [...eventPlanKeys.plan(plan.id), 'recommendations'] })
      setAdded(summary)
    },
  })
  const editable = plans.data?.data.filter((plan) => plan.role !== 'viewer') ?? []
  const what = photo ? `this photo by ${supplier.name}` : supplier.name

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg">Add to plan</DialogTitle>
          <DialogDescription>Choose a plan for {what}. {photo ? 'It goes to the plan\'s inspiration.' : 'This does not contact or book them.'}</DialogDescription>
        </DialogHeader>
        {plans.isPending ? <Loading label="Loading your plans…"><SkeletonText lines={3} className="gap-4 py-2" /></Loading>
          : !plans.data ? <FormAlert error={toApiError(plans.error)} onRetry={() => void plans.refetch()} />
            : editable.length === 0 ? <p>You have no plan yet. Make one and we add {what} to it.</p> : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {editable.map((plan) => (
                  <li key={plan.id}>
                    <button type="button" aria-disabled={add.isPending} onClick={() => { if (!add.isPending) add.mutate(plan) }} className="flex min-h-14 w-full flex-col justify-center px-4 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                      <span className="max-w-full text-base font-semibold break-words">{plan.title}</span>
                      <span className="text-muted-foreground">{[plan.event_date ? planDate(plan.event_date) : 'No date yet', plan.role === 'editor' && plan.owner_name && `${plan.owner_name}'s plan`].filter(Boolean).join(' · ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
        {/* Always mounted, so screen readers announce the text when it appears. */}
        <div role="status">
          {add.isPending ? 'Adding…' : added && <p className="rounded-md bg-brand-subtle p-3">Added to {added.title}. <Link replace={replace} href={`/account/plans/${added.id}/${photo ? 'inspiration' : 'suppliers'}`} className="inline-flex min-h-6 items-center font-semibold underline">Open plan</Link></p>}
        </div>
        {add.isError && <FormAlert error={withFieldMessage(toApiError(add.error))} />}
        <DialogFooter>
          <Button asChild variant={editable.length === 0 && plans.data ? 'default' : 'outline'} size="lg"><Link replace={replace} href={`/account/plans/new?${photo ? `photo=${encodeURIComponent(photo)}` : `supplier=${encodeURIComponent(supplier.slug)}`}`}>New plan</Link></Button>
          <Button type="button" variant="ghost" size="lg" onClick={onClose}>{added ? 'Done' : 'Close'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

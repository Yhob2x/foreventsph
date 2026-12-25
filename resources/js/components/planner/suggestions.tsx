import { useInfiniteQuery } from '@tanstack/react-query'
import { CheckIcon } from 'dafyn'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { ASK_FIRST } from '@/components/planner/plan-text'
import { SupplierLine } from '@/components/planner/supplier-line'
import type { PlanChange } from '@/components/planner/use-plan-change'
import { SkeletonCards } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { addPlanSupplier, eventPlanKeys, getPlanRecommendations, type Plan, type PlanRecommendations, type PlanSupplier } from '@/lib/event-plans'
import type { PublicSupplier } from '@/lib/public/discovery'

type Group = PlanRecommendations['data'][number]
type PickButton = { label: string; busy: boolean; onPick: (supplier: PublicSupplier) => void }

/** Suppliers for one service. Paid places never mix with the suggestions: they stand apart, with their label. */
export function SuggestionGroup({ suggestions, sponsored, pick }: Pick<Group, 'suggestions' | 'sponsored'> & { pick?: PickButton }) {
  const button = (supplier: PublicSupplier) => pick && (
    <Button type="button" variant="outline" className="mt-4 h-11 w-full" disabled={pick.busy} aria-label={`${pick.label}: ${supplier.name}`} onClick={() => pick.onPick(supplier)}>{pick.label}</Button>
  )
  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {suggestions.map(({ supplier, reasons }) => (
          <li key={supplier.slug} className="flex min-w-0 flex-col justify-between rounded-lg border border-border p-4">
            <SupplierLine supplier={supplier}>
              {reasons.length > 0 && (
                <ul aria-label="Why we suggest them" className="mt-3 grid gap-1 text-sm">
                  {reasons.map((reason) => <li key={reason} className="flex items-start gap-2"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-strong" />{reason}</li>)}
                </ul>
              )}
            </SupplierLine>
            {button(supplier)}
          </li>
        ))}
      </ul>
      {sponsored.length > 0 && (
        <div className="mt-4 rounded-lg bg-muted p-4">
          <p className="text-sm text-muted-foreground">Paid places. They do not change the suggestions above.</p>
          <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sponsored.map(({ supplier, label }) => (
              <li key={supplier.slug} className="flex min-w-0 flex-col justify-between rounded-lg border border-border bg-white p-4">
                <div>
                  <p className="mb-2 w-fit rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold">{label}</p>
                  <SupplierLine supplier={supplier} featured />
                </div>
                {button(supplier)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

/** Every suggestion for one service, a page at a time. With `replaces`, the choice takes the place of that supplier. */
export function ServiceSuggestions({ plan, category, canEdit, change, replaces, onPicked }: { plan: Plan; category: { slug: string; name: string }; canEdit: boolean; change: PlanChange; replaces?: PlanSupplier; onPicked?: () => void }) {
  const query = useInfiniteQuery({
    queryKey: [...eventPlanKeys.recommendations(plan.id, category.slug), 'pages'],
    queryFn: ({ pageParam }) => getPlanRecommendations(plan.id, category.slug, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, _, page) => (last.data[0]?.more ? page + 1 : undefined),
  })
  const [error, setError] = useState<unknown>(null)
  const groups = query.data?.pages.flatMap((page) => page.data) ?? []
  // A supplier can move between pages while the plan changes: shown once.
  const suggestions = [...new Map(groups.flatMap((group) => group.suggestions).map((entry) => [entry.supplier.slug, entry])).values()]
  const sponsored = groups[0]?.sponsored ?? []

  const pick = (supplier: PublicSupplier) => {
    setError(null)
    change.save(
      () => addPlanSupplier(plan.id, { supplier: supplier.slug, category: category.slug, ...(replaces ? { replaces: replaces.id } : {}) }),
      replaces ? `${supplier.name} replaces the earlier choice.` : `${supplier.name} added to your plan.`,
    ).then(onPicked, setError)
  }

  if (query.isPending) return <SkeletonCards label="Looking for suppliers…" count={3} lines={3} className="md:grid-cols-2 xl:grid-cols-3" />
  if (!query.data) return <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  return (
    <div className="grid grid-cols-1 gap-4">
      {error !== null && <FormAlert error={toApiError(error)} />}
      {suggestions.length === 0 && (
        <p className="rounded-lg bg-muted p-6 text-center">{plan.location ? `No other ${category.name} supplier on foreventsPh serves ${plan.location.name} yet.` : `No other ${category.name} supplier is on foreventsPh yet.`}</p>
      )}
      <SuggestionGroup suggestions={suggestions} sponsored={sponsored} pick={canEdit ? { label: replaces ? 'Choose instead' : 'Add to plan', busy: change.busy, onPick: pick } : undefined} />
      {query.hasNextPage && <Button type="button" variant="outline" size="lg" className="justify-self-center" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{query.isFetchingNextPage ? 'Loading…' : 'Show more'}</Button>}
    </div>
  )
}

/** "Find another": the same suggestions, to take the place of a supplier in the plan. */
export function ReplaceDialog({ plan, row, change, onClose }: { plan: Plan; row: PlanSupplier & { category: { slug: string; name: string } }; change: PlanChange; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-lg">Find another {row.category.name} supplier</DialogTitle>
          <DialogDescription>{row.supplier ? `${row.supplier.name} stays in your plan with your notes, marked as not chosen.` : 'The earlier supplier stays in your plan, marked as unavailable.'} {ASK_FIRST}</DialogDescription>
        </DialogHeader>
        <ServiceSuggestions plan={plan} category={row.category} canEdit change={change} replaces={row} onPicked={onClose} />
      </DialogContent>
    </Dialog>
  )
}

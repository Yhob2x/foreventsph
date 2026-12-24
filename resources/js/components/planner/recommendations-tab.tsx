import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { ASK_FIRST } from '@/components/planner/plan-text'
import { labelClass, fieldClass } from '@/components/planner/event-form'
import { ServiceSuggestions, SuggestionGroup } from '@/components/planner/suggestions'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { SkeletonCards } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { addPlanSupplier, eventPlanKeys, getPlanRecommendations } from '@/lib/event-plans'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

export function RecommendationsTab({ plan, canEdit, change }: PlanTabProps) {
  const [slug, setSlug] = useState('')
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const start = useQuery({ queryKey: eventPlanKeys.recommendations(plan.id), queryFn: () => getPlanRecommendations(plan.id), enabled: slug === '' })
  const chosen = categories.data?.find((category) => category.slug === slug) ?? start.data?.open_categories.find((category) => category.slug === slug)

  return (
    <div>
      <TabHeader title="Suggested suppliers" text={`Suppliers that offer the service${plan.location ? ` and serve ${plan.location.name}` : ''}. ${ASK_FIRST}`} />
      <div className="mt-6 max-w-sm">
        <label htmlFor="suggestion-service" className={labelClass}>Service</label>
        <select id="suggestion-service" value={slug} onChange={(event) => setSlug(event.target.value)} className={fieldClass}>
          <option value="">What your plan still needs</option>
          {(categories.data ?? []).map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
        </select>
      </div>
      {chosen ? (
        <section aria-label={chosen.name} className="mt-8"><h3 className="mb-4 text-lg font-semibold">{chosen.name}</h3><ServiceSuggestions key={chosen.slug} plan={plan} category={chosen} canEdit={canEdit} change={change} /></section>
      ) : start.isPending ? (
        <div className="mt-8"><SkeletonCards label="Looking for suppliers…" count={3} lines={3} className="md:grid-cols-2 xl:grid-cols-3" /></div>
      ) : !start.data ? (
        <div className="mt-8"><FormAlert error={toApiError(start.error)} onRetry={() => void start.refetch()} /></div>
      ) : start.data.data.length === 0 ? (
        <Empty><p>Your open tasks have a supplier for every service. Choose a service above to look for more.</p></Empty>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-10">
          {start.data.data.map((group) => (
            <section key={group.category.slug} aria-label={group.category.name}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold">{group.category.name}</h3>
                {group.more && <Button type="button" variant="ghost" className="h-11" aria-label={`Show more ${group.category.name} suppliers`} onClick={() => { setSlug(group.category.slug); window.scrollTo(0, 0) }}>Show more</Button>}
              </div>
              {group.suggestions.length === 0 && <p className="text-muted-foreground">{plan.location ? `No supplier on foreventsPh serves ${plan.location.name} for this yet.` : 'No supplier offers this on foreventsPh yet.'}</p>}
              <SuggestionGroup
                suggestions={group.suggestions}
                sponsored={group.sponsored}
                pick={canEdit ? { label: 'Add to plan', busy: change.busy, onPick: (supplier) => change.apply(() => addPlanSupplier(plan.id, { supplier: supplier.slug, category: group.category.slug }), `${supplier.name} added to your plan.`) } : undefined}
              />
            </section>
          ))}
          {start.data.open_categories.length > start.data.data.length && <p className="text-sm text-muted-foreground">Also still open: {start.data.open_categories.slice(start.data.data.length).map((category) => category.name).join(', ')}.</p>}
        </div>
      )}
    </div>
  )
}

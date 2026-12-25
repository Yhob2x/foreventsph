import { useQuery } from '@tanstack/react-query'
import { CaretRightIcon, CheckCircleIcon } from 'dafyn'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { ASK_FIRST, OPEN_TILE } from '@/components/planner/plan-text'
import { labelClass, fieldClass } from '@/components/planner/event-form'
import { ServiceSuggestions, SuggestionGroup } from '@/components/planner/suggestions'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { SkeletonCards } from '@/components/skeletons'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { Button } from '@/components/ui/button'
import { usePageUrl } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { addPlanSupplier, eventPlanKeys, getPlanRecommendations } from '@/lib/event-plans'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

export function RecommendationsTab({ plan, canEdit, change }: PlanTabProps) {
  const { searchParams } = usePageUrl()
  const [slug, setSlug] = useState(searchParams.get('service') ?? '')
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  // From an old link: show what the plan needs instead of waiting for a service that is not there.
  const isUnknown = !categories.isPending && !categories.data?.some((category) => category.slug === slug)
  const start = useQuery({ queryKey: eventPlanKeys.recommendations(plan.id), queryFn: () => getPlanRecommendations(plan.id), enabled: slug === '' || isUnknown })
  // A service that nobody offers here is one line, not a heading with nothing under it.
  const groups = start.data?.data.filter((group) => group.suggestions.length + group.sponsored.length > 0) ?? []
  const nobody = start.data?.data.filter((group) => !groups.includes(group)).map((group) => group.category) ?? []
  const more = start.data?.open_categories.slice(start.data.data.length) ?? []
  const choose = (next: string) => { setSlug(next); window.scrollTo(0, 0) }
  const tiles = (list: { slug: string; name: string }[]) => (
    <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((category) => <li key={category.slug}><button type="button" onClick={() => choose(category.slug)} className={`${OPEN_TILE} w-full`}><ServiceIcon slug={category.slug} className="size-5 shrink-0 text-brand-strong" /><span className="min-w-0 flex-1 break-words">{category.name}</span><CaretRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /></button></li>)}
    </ul>
  )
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
        <section aria-label={chosen.name} className="mt-8"><h3 className="mb-4 flex items-center gap-2 text-lg font-semibold"><ServiceIcon slug={chosen.slug} className="size-6 shrink-0 text-brand-strong" />{chosen.name}</h3><ServiceSuggestions key={chosen.slug} plan={plan} category={chosen} canEdit={canEdit} change={change} /></section>
      ) : start.isPending ? (
        <div className="mt-8"><SkeletonCards label="Looking for suppliers…" count={3} lines={3} className="md:grid-cols-2 xl:grid-cols-3" /></div>
      ) : !start.data ? (
        <div className="mt-8"><FormAlert error={toApiError(start.error)} onRetry={() => void start.refetch()} /></div>
      ) : start.data.data.length === 0 ? (
        <Empty icon={CheckCircleIcon}><p>Your open tasks have a supplier for every service. Choose a service above to look for more.</p></Empty>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-10">
          {groups.map((group) => (
            <section key={group.category.slug} aria-label={group.category.name}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-lg font-semibold"><ServiceIcon slug={group.category.slug} className="size-6 shrink-0 text-brand-strong" />{group.category.name}</h3>
                {group.more && <Button type="button" variant="ghost" className="h-11" aria-label={`Show more ${group.category.name} suppliers`} onClick={() => choose(group.category.slug)}>Show more</Button>}
              </div>
              <SuggestionGroup
                suggestions={group.suggestions}
                sponsored={group.sponsored}
                pick={canEdit ? { label: 'Add to plan', busy: change.busy, onPick: (supplier) => change.apply(() => addPlanSupplier(plan.id, { supplier: supplier.slug, category: group.category.slug }), `${supplier.name} added to your plan.`) } : undefined}
              />
            </section>
          ))}
          {more.length > 0 && <section aria-labelledby="more-services"><h3 id="more-services" className="text-lg font-semibold">Look for these next</h3>{tiles(more)}</section>}
          {nobody.length > 0 && (
            <section aria-labelledby="no-suppliers">
              <h3 id="no-suppliers" className="text-lg font-semibold">Nobody here yet</h3>
              <p className="mt-1 text-sm text-muted-foreground">{plan.location ? `No supplier on foreventsPh serves ${plan.location.name} for these yet.` : 'No supplier on foreventsPh offers these yet.'}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {nobody.map((category) => <li key={category.slug} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-muted px-3 text-sm"><ServiceIcon slug={category.slug} className="size-4 shrink-0" />{category.name}</li>)}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

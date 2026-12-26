import { SelectionSection } from '@/components/supplier/selection-section'
import type { FormStep } from '@/components/supplier/step-nav'
import { useEntitlements } from '@/hooks/use-business'
import { MAX_CATEGORIES, type Business } from '@/lib/supplier/api'
import type { listCategories, PublicLocation } from '@/lib/taxonomy/public'

/** What the business offers; in the edit dialog and as a step of the Go live card. */
export function CategoriesSection({ business, categories, step }: { business: Business; categories: Awaited<ReturnType<typeof listCategories>>; step?: FormStep }) {
  return (
    <SelectionSection
      businessId={business.id}
      kind="categories"
      title="Categories"
      description="What you offer. Your main category is shown first on your profile."
      options={categories.map((c) => ({ slug: c.slug, label: c.name }))}
      initial={business.categories.map((c) => c.slug)}
      max={MAX_CATEGORIES}
      minOne
      withPrimary
      emptyText="No categories are available yet."
      step={step}
    />
  )
}

/** Where the business takes bookings, up to its plan limit. */
export function ServiceAreasSection({ business, places, step }: { business: Business; places: PublicLocation[]; step?: FormStep }) {
  const entitlements = useEntitlements(business.id)
  return (
    <SelectionSection
      businessId={business.id}
      kind="service-areas"
      title="Service areas"
      description={`Where you take bookings. Choosing a province covers every town in it.${business.service_areas.some((a) => a.hidden_by_plan)
        ? ' You have more places than your plan allows. Customers do not find you in the hidden ones. Untick the places you do not need, and the others take their spot.' : ''}`}
      options={places
        .filter((p) => p.type === 'province' || p.type === 'city' || p.type === 'municipality')
        .map((p) => ({
          slug: p.slug, label: p.name,
          hint: [p.type === 'province' ? 'whole province' : p.parent?.name, business.service_areas.some((a) => a.slug === p.slug && a.hidden_by_plan) && 'hidden by your plan'].filter(Boolean).join(' · '),
        }))}
      initial={business.service_areas.map((a) => a.slug)}
      max={entitlements.data?.limits.service_areas.max ?? null}
      maxReason={entitlements.data?.plan.name ? `${entitlements.data.plan.name} plan limit` : undefined}
      minOne
      emptyText="No places are open yet. foreventsPh starts in City of Kabankalan; places are added as we expand."
      step={step}
    />
  )
}

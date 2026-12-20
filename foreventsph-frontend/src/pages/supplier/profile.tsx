import { useQuery } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { BusinessSwitcher } from '@/components/supplier/business-switcher'
import { CompletenessPanel } from '@/components/supplier/completeness-panel'
import { ContactSection } from '@/components/supplier/contact-section'
import { DetailsSection } from '@/components/supplier/details-section'
import { ImagesSection } from '@/components/supplier/images-section'
import { SelectionSection } from '@/components/supplier/selection-section'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness, useEntitlements } from '@/hooks/use-business'
import { MAX_CATEGORIES } from '@/lib/supplier/api'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'


/** Business profile editor (M09): details, logo and cover, location and contact, categories, service areas, event types. */
export function SupplierProfilePage() {
  usePageTitle('Business profile')
  const { active } = useActiveBusiness()
  const business = useBusiness(active?.id)
  const entitlements = useEntitlements(active?.id)
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, staleTime: 300_000 })
  const eventTypes = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes, staleTime: 300_000 })
  const places = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, staleTime: 300_000 })

  if (!active) {
    return <p className="px-4 py-8 sm:px-6">This account has no business yet.</p>
  }

  const failed = [business, categories, eventTypes, places].find((q) => q.isError)
  if (failed) {
    return (
      <div className="px-4 py-8 sm:px-6">
        <FormAlert error={toApiError(failed.error)} />
      </div>
    )
  }

  if (!business.data || !categories.data || !eventTypes.data || !places.data) {
    return (
      <p role="status" aria-live="polite" className="px-4 py-8 text-muted-foreground sm:px-6">
        Loading your business profile…
      </p>
    )
  }

  const data = business.data
  const categoryList = categories.data
  const eventTypeList = eventTypes.data
  const placeList = places.data
  const serviceAreaMax = entitlements.data?.limits.service_areas.max ?? null
  const planName = entitlements.data?.plan.name

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Business profile</h1>
          <p className="mt-1 text-muted-foreground">
            Changes save per section. Your profile stays private until it is reviewed and published.
          </p>
        </div>
        <BusinessSwitcher />
      </div>

      <div className="mt-8 grid gap-6">
        <CompletenessPanel completeness={data.completeness} />
        <DetailsSection business={data} />
        <ImagesSection business={data} />
        <ContactSection business={data} places={placeList} />
        <SelectionSection
          businessId={data.id}
          kind="categories"
          title="Categories"
          description="What you offer. Your main category is shown first on your profile."
          options={categoryList.map((c) => ({ slug: c.slug, label: c.name }))}
          initial={data.categories.map((c) => c.slug)}
          max={MAX_CATEGORIES}
          minOne
          withPrimary
          emptyText="No categories are available yet."
        />
        <SelectionSection
          businessId={data.id}
          kind="service-areas"
          title="Service areas"
          description="Where you take bookings. Choosing a province covers every town in it."
          options={placeList
            .filter((p) => p.type === 'province' || p.type === 'city' || p.type === 'municipality')
            .map((p) => ({
              slug: p.slug,
              label: p.name,
              hint: p.type === 'province' ? 'whole province' : p.parent?.name,
            }))}
          initial={data.service_areas.map((a) => a.slug)}
          max={serviceAreaMax}
          maxReason={planName ? `${planName} plan limit` : undefined}
          minOne
          emptyText="No places are open yet. foreventsPh starts in Kabankalan City; places are added as we expand."
        />
        <SelectionSection
          businessId={data.id}
          kind="event-types"
          title="Events you serve"
          description="Helps customers planning a specific event find you."
          options={eventTypeList.map((e) => ({ slug: e.slug, label: e.name }))}
          initial={data.event_types.map((e) => e.slug)}
          max={null}
          emptyText="No event types are available yet."
        />
      </div>
    </div>
  )
}

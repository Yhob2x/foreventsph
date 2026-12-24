import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { DesignList } from '@/components/supplier/promo/design-list'
import { LoadingShapes } from '@/components/supplier/promo/loading-shapes'
import { PromoEditor } from '@/components/supplier/promo/promo-editor'
import { TemplateDialog } from '@/components/supplier/promo/template-dialog'
import { TemplateLibrary } from '@/components/supplier/promo/template-library'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { usePageTitle } from '@/hooks/use-page-title'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { getDesigns, getStudio, promoKeys, type GoTo } from '@/lib/supplier/promo-api'
import { tabClass } from '@/components/profile/tab-class'

/**
 * Promo Studio (WP-2.15): template library, preview and design editor. The URL holds the place:
 * `?template=` a preview (activation notices link there), `?template=&new=1` a new design, `?design=` a saved one.
 * Not `edit`: the profile around this tab opens its own edit dialog on that parameter.
 */
export function SupplierPromoPage() {
  usePageTitle('Promo Studio')
  const { active } = useActiveBusiness()
  const [params, setParams] = useSearchParams()
  const businessId = active?.id ?? ''
  const studio = useQuery({ queryKey: promoKeys.studio(businessId), queryFn: () => getStudio(businessId), enabled: !!active, staleTime: 0 })
  const designs = useQuery({ queryKey: promoKeys.designs(businessId), queryFn: () => getDesigns(businessId), enabled: !!active })
  const template = params.get('template')
  const design = params.get('design')
  const editing = !!design || (!!template && params.has('new'))
  const showDesigns = params.get('view') === 'designs'

  const go: GoTo = (place, options) => {
    const next = new URLSearchParams(window.location.search)
    for (const key of ['template', 'new', 'shape', 'design', 'view']) next.delete(key)
    for (const [key, value] of Object.entries(place)) next.set(key, value)
    setParams(next, options)
  }

  // Start at the top of the screen that opened, but leave the focus alone on the first load.
  const heading = useRef<HTMLHeadingElement>(null)
  const wasEditing = useRef(editing)
  useEffect(() => {
    if (wasEditing.current === editing) return
    wasEditing.current = editing
    heading.current?.focus()
  }, [editing])

  if (!active) return <AddBusiness />

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-2xl font-semibold tracking-tight outline-none">Promo Studio</h2>
      {!editing && <p className="mt-1 text-sm text-muted-foreground">Make promo pictures from your own services and photos.</p>}

      {!editing && (
        <div role="group" aria-label="Promo Studio views" className="mt-4 flex gap-6 border-b border-border">
          <button type="button" aria-pressed={!showDesigns} onClick={() => go({})} className={tabClass(!showDesigns)}>Templates</button>
          <button type="button" aria-pressed={showDesigns} onClick={() => go({ view: 'designs' })} className={tabClass(showDesigns)}>My designs{designs.data ? ` (${designs.data.length})` : ''}</button>
        </div>
      )}

      <div className="mt-6">
        {studio.isPending ? <LoadingShapes label="Loading Promo Studio…" />
          : !studio.data ? <FormAlert error={toApiError(studio.error)} onRetry={() => void studio.refetch()} />
          : editing ? <PromoEditor businessId={active.id} slug={active.slug} studio={studio.data} designId={design} templateId={template} shape={params.get('shape')} go={go} />
          : showDesigns ? <DesignList businessId={active.id} slug={active.slug} studio={studio.data} go={go} />
          : <TemplateLibrary businessId={active.id} studio={studio.data} go={go} />}
      </div>

      {template && !editing && studio.data && <TemplateDialog key={template} businessId={active.id} templateId={template} studio={studio.data} go={go} />}
    </div>
  )
}

export default SupplierPromoPage

import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { PremiumPanel, TierBadge } from '@/components/supplier/promo/premium'
import { PromoPreview, ShapePicker } from '@/components/supplier/promo/promo-preview'
import { Loading, SkeletonButton, SkeletonImage, SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { getTemplate, promoKeys, ratioOf, recordPromoEvent, type GoTo, type PromoRatioKey, type PromoStudio, type PromoTemplate } from '@/lib/supplier/promo-api'

const FIELD_NAME = { headline: 'headline', subline: 'short line', body: 'text', price: 'price', details: 'inclusions', cta: 'button text' }

function editableText({ fields, photos, mirrors }: PromoTemplate['editable']) {
  const words = fields.map((field) => FIELD_NAME[field])
  if (photos > 0) words.push(photos === 1 ? '1 photo' : `up to ${photos} photos`)
  if (mirrors) words.push('arrangement')
  words.push('colors')
  const list = `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
  return list.charAt(0).toUpperCase() + list.slice(1)
}

/** One template drawn with the supplier's own details, with the way on: use it, or what Pro templates add. */
export function TemplateDialog({ businessId, templateId, studio, go }: { businessId: string; templateId: string; studio: PromoStudio; go: GoTo }) {
  // Always asked again: access may have started since the last look.
  const query = useQuery({ queryKey: promoKeys.template(businessId, templateId), queryFn: () => getTemplate(businessId, templateId), staleTime: 0 })
  const [shape, setShape] = useState<PromoRatioKey | null>(null)
  const template = query.data
  const viewed = useRef(false)
  const found = !!template
  useEffect(() => {
    if (!found || viewed.current) return
    viewed.current = true
    recordPromoEvent(businessId, templateId, 'view').catch(() => {})
  }, [businessId, found, templateId])
  const ratio = template && ratioOf(template, shape)

  return (
    <Dialog open onOpenChange={(open) => !open && go({}, { replace: true })}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-xl leading-tight font-semibold">{template?.name ?? 'Template preview'}</DialogTitle>
          <DialogDescription>{template ? template.description ?? template.purpose.name : query.isError ? 'This template could not be opened.' : 'With your own business details.'}</DialogDescription>
        </DialogHeader>
        {query.isError && !template && (
          <FormAlert
            error={toApiError(query.error)}
            onRetry={() => void query.refetch()}
          />
        )}
        {query.isPending && (
          <Loading label="Loading template…" className="grid gap-5 md:grid-cols-2">
            <SkeletonImage className="aspect-square rounded-lg" />
            <div className="grid content-start gap-5"><SkeletonButton className="w-44" /><SkeletonText lines={4} className="gap-2" /></div>
          </Loading>
        )}
        {template && ratio && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="grid min-w-0 grid-cols-1 content-start gap-4">
              <PromoPreview businessId={businessId} templateId={template.id} ratio={ratio} content={template.defaults} alt={`${template.name} with your business details`} className="max-h-[60dvh]" />
              <ShapePicker ratios={template.ratios} value={ratio} onChange={(next) => setShape(next.key)} />
            </div>
            <div className="grid min-w-0 grid-cols-1 content-start gap-5">
              <div><TierBadge tier={template.tier} /></div>
              {template.allowed ? (
                <Button type="button" size="lg" className="justify-self-start" onClick={() => {
                  recordPromoEvent(businessId, template.id, 'select').catch(() => {})
                  go({ template: template.id, new: '1', shape: ratio.key })
                }}>Use this template</Button>
              ) : (
                <PremiumPanel businessId={businessId} templateId={template.id} access={studio.access} />
              )}
              <dl className="grid gap-3 text-sm">
                <div><dt className="text-muted-foreground">You can change</dt><dd className="font-medium">{editableText(template.editable)}</dd></div>
                <div><dt className="text-muted-foreground">Made for</dt><dd className="font-medium">{template.categories.map((category) => category.name).join(', ') || 'Every category'}</dd></div>
              </dl>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

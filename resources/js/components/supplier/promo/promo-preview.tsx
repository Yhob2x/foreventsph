import { useId } from 'react'
import { DrawnPreview } from '@/components/drawn-preview'
import { cleanContent, previewTemplate, promoKeys, RATIO_LABEL, type PromoContent, type PromoRatio } from '@/lib/supplier/promo-api'
import { cn } from '@/lib/utils'

/** The template drawn by the server with this content. */
export function PromoPreview({ businessId, templateId, ratio, content, alt, className }: {
  businessId: string; templateId: string; ratio: PromoRatio; content: PromoContent; alt: string; className?: string
}) {
  return (
    <DrawnPreview
      input={content} ratio={ratio} alt={alt} className={className}
      queryKey={(settled) => promoKeys.preview(businessId, templateId, ratio.key, cleanContent(settled))}
      draw={(settled) => previewTemplate(businessId, templateId, { ratio: ratio.key, content: cleanContent(settled) })}
    />
  )
}

export function ShapePicker({ ratios, value, onChange }: { ratios: PromoRatio[]; value: PromoRatio; onChange: (ratio: PromoRatio) => void }) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">Shape</legend>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {ratios.map((ratio) => (
          <label key={ratio.key} className={cn(
            'relative flex min-h-11 cursor-pointer flex-col justify-center rounded-lg border px-2 py-1 text-sm sm:px-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
            ratio.key === value.key ? 'border-primary bg-brand-subtle ring-1 ring-primary' : 'border-border hover:bg-muted',
          )}>
            <input type="radio" name={name} checked={ratio.key === value.key} onChange={() => onChange(ratio)} className="sr-only" />
            <span className="font-semibold">{RATIO_LABEL[ratio.key]}</span>
            <span className="text-xs text-muted-foreground">{ratio.width} × {ratio.height}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { cleanContent, previewTemplate, promoKeys, RATIO_LABEL, type PromoContent, type PromoRatio } from '@/lib/supplier/promo-api'
import { cn } from '@/lib/utils'

/** The template drawn by the server with this content. Waits for a pause in typing and keeps the last picture meanwhile. */
export function PromoPreview({ businessId, templateId, ratio, content, alt, className }: {
  businessId: string; templateId: string; ratio: PromoRatio; content: PromoContent; alt: string; className?: string
}) {
  const [settled, setSettled] = useState(content)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(content), 700)
    return () => clearTimeout(timer)
  }, [content])
  const drawn = cleanContent(settled)
  const picture = useQuery({
    queryKey: promoKeys.preview(businessId, templateId, ratio.key, drawn),
    queryFn: () => previewTemplate(businessId, templateId, { ratio: ratio.key, content: drawn }),
    placeholderData: keepPreviousData,
    // The same content is never drawn twice while it is on screen; soon after leaving, a changed profile shows again.
    staleTime: Infinity,
    gcTime: 10_000,
    retry: false,
  })
  // The last good picture stays when a later one fails.
  const [shown, setShown] = useState<Blob>()
  if (picture.data && picture.data !== shown) setShown(picture.data)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!shown) return
    const next = URL.createObjectURL(shown)
    // The object URL is an outside resource: made and revoked here, so its state is set here too.
    // oxlint-disable-next-line react/set-state-in-effect
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [shown])

  return (
    <div className="grid gap-3">
      <div aria-busy={picture.isFetching} style={{ aspectRatio: `${ratio.width} / ${ratio.height}` }} className={cn('relative w-full overflow-hidden rounded-lg border border-border bg-muted', className)}>
        {url && <img src={url} alt={alt} className={cn('absolute inset-0 size-full object-contain transition-opacity', picture.isFetching && 'opacity-50')} />}
        <p role="status" className={picture.isFetching ? 'absolute inset-0 flex items-center justify-center text-sm font-semibold' : 'sr-only'}>
          {picture.isFetching ? 'Drawing your preview…' : picture.isSuccess ? 'Preview ready' : ''}
        </p>
      </div>
      {picture.isError && <FormAlert error={withFieldMessage(picture.error)} onRetry={() => void picture.refetch()} />}
    </div>
  )
}

export function ShapePicker({ ratios, value, onChange }: { ratios: PromoRatio[]; value: PromoRatio; onChange: (ratio: PromoRatio) => void }) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">Shape</legend>
      <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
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

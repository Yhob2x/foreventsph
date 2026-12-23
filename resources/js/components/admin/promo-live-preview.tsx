import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { BlobImage } from '@/components/admin/promo-picture'
import { controlClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { humanize } from '@/lib/admin/format'
import { adminPromoKey, drawPromoPreview, type AdminPromoTemplate, type PromoOptions, type PromoRatio, type PromoSettings } from '@/lib/admin/promo-api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { cn } from '@/lib/utils'

export const PREVIEW_DELAY = 800
const HEX = /^#[0-9a-f]{6}$/i

/** The settings in the form, drawn by the server a moment after the last change. */
export function PromoLivePreview({ settings, template, options }: { settings: Pick<PromoSettings, 'composition' | 'look' | 'copy' | 'ratios'>; template: AdminPromoTemplate | null; options: PromoOptions }) {
  const [shape, setShape] = useState<PromoRatio | null>(null)
  const ratio = shape && settings.ratios.includes(shape) ? shape : (settings.ratios[0] ?? 'square')
  const drawing = JSON.stringify({ composition: settings.composition, look: settings.look, copy: settings.copy })
  const [settled, setSettled] = useState(drawing)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(drawing), PREVIEW_DELAY)
    return () => clearTimeout(timer)
  }, [drawing])
  const input = JSON.parse(settled) as Pick<PromoSettings, 'composition' | 'look' | 'copy'>
  const complete = options.colors.every((color) => HEX.test(input.look[color]))
  const preview = useQuery({
    // The preview address changes when the stored artwork does.
    queryKey: [...adminPromoKey, 'preview', settled, ratio, template?.preview_url],
    queryFn: ({ signal }) => drawPromoPreview({ ...input, ratio, template: template?.id ?? null }, signal),
    enabled: complete, placeholderData: keepPreviousData, staleTime: Infinity, gcTime: 60_000, retry: false,
  })
  const size = options.ratios.find((item) => item.key === ratio)
  const updating = drawing !== settled || preview.isFetching

  return (
    <section aria-label="Preview" className="grid content-start gap-3">
      <label className="grid gap-1.5 text-sm font-medium">
        Preview shape
        <select value={ratio} onChange={(event) => setShape(event.target.value as PromoRatio)} className={controlClass}>
          {settings.ratios.map((key) => <option key={key} value={key}>{humanize(key)}</option>)}
        </select>
      </label>
      <div aria-busy={updating} style={{ aspectRatio: size && `${size.width}/${size.height}` }} className="relative w-full overflow-hidden rounded-lg border border-border bg-muted">
        {preview.data && <BlobImage blob={preview.data} alt="Preview with placeholder content" className={cn('size-full object-contain transition-opacity', updating && 'opacity-50')} />}
        <p role="status" className={updating ? 'absolute inset-0 flex items-center justify-center text-sm font-semibold' : 'sr-only'}>{updating ? 'Drawing…' : preview.isSuccess ? 'Preview ready' : ''}</p>
      </div>
      {!complete && <p className="text-sm text-muted-foreground">Enter all colors like #1A2B3C to see the preview.</p>}
      {preview.isError && <FormAlert error={withFieldMessage(preview.error)} onRetry={() => void preview.refetch()} />}
      <p className="text-xs text-muted-foreground">Placeholder content. Suppliers see their own details and photos.</p>
    </section>
  )
}

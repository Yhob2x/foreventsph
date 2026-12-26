import { useMutation } from '@tanstack/react-query'
import { CloseIcon } from 'dafyn'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { PAUSED_TEXT, PhotoDrop, RightsCheckbox, UploadTile } from '@/components/supplier/photo-upload'
import { SectionCard } from '@/components/supplier/section-card'
import { StepNav, type FormStep } from '@/components/supplier/step-nav'
import { useEntitlements } from '@/hooks/use-business'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { usePhotoUploads } from '@/hooks/use-photo-uploads'
import { withFieldMessage } from '@/lib/auth/form-errors'
import type { Business } from '@/lib/supplier/api'
import { MIN_PHOTOS, stepPhotos } from '@/lib/supplier/go-live'
import { deletePortfolioItem, itemName, type PortfolioItem } from '@/lib/supplier/portfolio-api'
import { toast } from '@/lib/toast'
import { useReportUnsaved } from '@/lib/unsaved'

/** Photos are uploaded here, as soon as they are chosen: the supplier never leaves the form for them. */
export function PhotosStep({ business, items, step }: { business: Business; items: PortfolioItem[]; step: FormStep }) {
  const limits = useEntitlements(business.id).data?.limits.portfolio_photos
  const [rights, setRights] = useState(false)
  const [short, setShort] = useState(false)
  const [deleting, setDeleting] = useState<PortfolioItem | null>(null)
  const { uploads, uploading, paused, error, refresh, add, upload, remove, waiting } = usePhotoUploads(business.id, { max: limits?.max, used: limits?.used ?? items.length })
  const discard = useMutation({
    mutationFn: (item: PortfolioItem) => deletePortfolioItem(business.id, item.id),
    onSuccess: () => toast('Photo deleted.'),
    onSettled: refresh,
  })
  // Leaving the step would stop the upload.
  useReportUnsaved(uploading || waiting.length > 0)
  useLeaveWarning(uploading || waiting.length > 0)
  const shown = items.filter((item) => item.type === 'image' && item.moderation_status !== 'removed')
  const count = stepPhotos(items).length
  const missing = MIN_PHOTOS - count
  const start = (batch: typeof waiting, allowed: boolean) => { if (allowed && batch.length > 0) void upload(batch, { rights: true }) }

  return (
    <SectionCard plain id="go-live-photos" title="Photos of your work" description={`Add at least ${MIN_PHOTOS}. Customers choose suppliers by their photos.`}>
      <div className="grid gap-5">
        <RightsCheckbox checked={rights} onChange={(checked) => {
          setRights(checked)
          if (!uploading) start(waiting, checked)
        }} />
        <div className="grid gap-1.5">
          <label htmlFor="go-live-photo-files" className="sr-only">Choose photos</label>
          <PhotoDrop id="go-live-photo-files" disabled={uploading} onFiles={(files) => { setShort(false); start(add(files), rights) }} />
          <p className="text-xs text-muted-foreground">JPEG, PNG, WebP or HEIC, up to 50 MB each.</p>
        </div>
        <p role="status" className="text-sm font-medium">
          {paused ? PAUSED_TEXT : missing > 0 ? `${count} of ${MIN_PHOTOS} photos added` : `${count} photos added. You can go on, or add more.`}
        </p>
        {!rights && waiting.length > 0 && <p role="alert" className="text-sm text-destructive">Tick the box above to upload your photos.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {discard.isError && <FormAlert error={withFieldMessage(discard.error)} />}
        {(shown.length > 0 || uploads.length > 0) && (
          <ul aria-label="Your photos" className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {shown.map((item, index) => {
              const image = item.image.card ?? item.image.thumb
              return (
                <li key={item.id} className="relative">
                  <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded bg-muted text-muted-foreground">
                    {image
                      ? <FadeImage key={image.url} src={image.url} alt={itemName(item, index)} loading="lazy" className="size-full object-cover" />
                      : item.processing_status === 'failed' ? 'Could not process. Delete it and try another.' : 'Preparing…'}
                  </div>
                  <button type="button" aria-label={`Delete ${itemName(item, index)}`} disabled={discard.isPending} onClick={() => setDeleting(item)} className="absolute top-1 right-1 flex size-11 items-center justify-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    <span className="flex size-7 items-center justify-center rounded-full bg-black/60 text-white"><CloseIcon aria-hidden="true" className="size-4" /></span>
                  </button>
                </li>
              )
            })}
            {uploads.filter((entry) => entry.status !== 'done').map((entry, index) => (
              <UploadTile key={entry.preview ?? `${entry.file.name}-${index}`} upload={entry} busy={uploading} onRetry={() => start([entry], rights)} onRemove={() => remove(entry)} />
            ))}
          </ul>
        )}
        {short && missing > 0 && <p role="alert" className="text-sm text-destructive">Add {missing} more {missing === 1 ? 'photo' : 'photos'} to go on.</p>}
        <StepNav back={step.back} pending={uploading} pendingLabel="Uploading…" onNext={() => { if (missing > 0) setShort(true); else step.next() }} />
      </div>
      <ConfirmDialog
        open={deleting !== null} title="Delete this photo?" description="It is removed from your profile. This cannot be undone." confirmLabel="Delete photo"
        onConfirm={() => { if (deleting) discard.mutate(deleting); setDeleting(null) }} onClose={() => setDeleting(null)}
      />
    </SectionCard>
  )
}

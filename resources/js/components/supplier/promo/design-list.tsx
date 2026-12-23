import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon, ImagesIcon, LockIcon } from 'dafyn'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { LoadingShapes } from '@/components/supplier/promo/loading-shapes'
import { UpgradeAction } from '@/components/supplier/promo/premium'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { deleteDesign, designPreviewUrl, exportDesign, formatDate, getDesigns, promoKeys, RATIO_LABEL, type GoTo, type PromoDesign, type PromoStudio } from '@/lib/supplier/promo-api'
import { downloadBlob } from '@/lib/supplier/share-card'

export function LockedNote() {
  return (
    <p className="flex gap-2 text-sm">
      <LockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> This design uses a Pro template, included with Pro and Premium. It is kept for you.
    </p>
  )
}

export function DeleteDesignDialog({ businessId, design, onClose, onDeleted }: { businessId: string; design: PromoDesign; onClose: () => void; onDeleted: () => void }) {
  const client = useQueryClient()
  const remove = useMutation({
    mutationFn: () => deleteDesign(businessId, design.id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: promoKeys.designs(businessId) })
      onDeleted()
    },
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this design?</DialogTitle>
          <DialogDescription>“{design.name}” is removed from your saved designs. This cannot be undone. Pictures you downloaded stay with you.</DialogDescription>
        </DialogHeader>
        {remove.isError && <FormAlert error={toApiError(remove.error)} />}
        <DialogFooter>
          <Button type="button" variant="outline" size="lg" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="destructive" size="lg" disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending ? 'Deleting…' : 'Delete design'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DesignList({ businessId, slug, studio, go }: { businessId: string; slug: string; studio: PromoStudio; go: GoTo }) {
  const designs = useQuery({ queryKey: promoKeys.designs(businessId), queryFn: () => getDesigns(businessId) })
  const [deleting, setDeleting] = useState<PromoDesign | null>(null)
  const download = useMutation({
    mutationFn: async (design: PromoDesign) => {
      const format = design.template.formats[0]
      downloadBlob(await exportDesign(businessId, design.id, format), `${slug}-${design.ratio}.${format}`)
    },
  })

  if (designs.isPending) return <LoadingShapes label="Loading your designs…" />
  if (designs.isError) return <FormAlert error={toApiError(designs.error)} onRetry={() => void designs.refetch()} />

  return (
    <div className="grid gap-4">
      {download.isError && <FormAlert error={toApiError(download.error)} />}
      <p role="status" className="text-sm empty:hidden">{download.isPending ? 'Preparing your picture…' : download.isSuccess ? 'Picture downloaded.' : ''}</p>
      {designs.data.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-border px-6 py-12 text-center">
          <ImagesIcon aria-hidden="true" className="size-8 text-muted-foreground" />
          <h3 className="mt-3 text-lg font-semibold">No saved designs yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">Pick a template, add your details and save it. It then waits here for you.</p>
          <Button type="button" size="lg" className="mt-4" onClick={() => go({})}>Browse templates</Button>
        </div>
      ) : (
        <ul aria-label="My designs" className="grid gap-x-4 gap-y-8 sm:grid-cols-2 sm:gap-x-6 2xl:grid-cols-3">
          {designs.data.map((design) => (
            <li key={design.id} className="grid min-w-0 content-start gap-2">
              <div className="aspect-square overflow-hidden rounded-lg border border-border bg-muted">
                <FadeImage key={design.updated_at} src={designPreviewUrl(businessId, design)} alt={`Preview of ${design.name}`} loading="lazy" decoding="async" className="size-full object-contain" failedClassName="aspect-auto" />
              </div>
              <h3 className="font-semibold break-words">{design.name}</h3>
              <p className="text-sm text-muted-foreground">{RATIO_LABEL[design.ratio]}{design.updated_at && ` · Changed ${formatDate(design.updated_at)}`}</p>
              {design.locked && <LockedNote />}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="lg" className="px-4" aria-label={`${design.locked ? 'View' : 'Open'} ${design.name}`} onClick={() => go({ design: design.id })}>{design.locked ? 'View' : 'Open'}</Button>
                {!design.locked && (
                  <Button type="button" variant="outline" size="lg" className="px-4" aria-label={`Download ${design.name}`} disabled={download.isPending} onClick={() => download.mutate(design)}>
                    <DownloadIcon aria-hidden="true" /> Download
                  </Button>
                )}
                <Button type="button" variant="ghost" size="lg" className="px-4 text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${design.name}`} onClick={() => setDeleting(design)}>Delete</Button>
              </div>
              {design.locked && <UpgradeAction businessId={businessId} templateId={design.template.id} checkoutUrl={studio.access.checkout_url} about={design.name} variant="outline" />}
            </li>
          ))}
        </ul>
      )}
      {deleting && <DeleteDesignDialog businessId={businessId} design={deleting} onClose={() => setDeleting(null)} onDeleted={() => setDeleting(null)} />}
    </div>
  )
}

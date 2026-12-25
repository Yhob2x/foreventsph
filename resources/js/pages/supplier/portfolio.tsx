import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownIcon, ArrowUpIcon, PlayIcon, UploadIcon } from 'dafyn'
import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { AddBusiness } from '@/components/supplier/add-business'
import { CollaborationsSection } from '@/components/supplier/collaborations-section'
import { PortfolioAlbums, selectClass } from '@/components/supplier/portfolio-albums'
import { ShareCardDialog } from '@/components/supplier/share-card-dialog'
import { SectionCard } from '@/components/supplier/section-card'
import { VideoLinkDialog } from '@/components/supplier/video-link-dialog'
import { SkeletonPhotos } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness } from '@/hooks/use-business'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, entitlementsKey, getEntitlements } from '@/lib/supplier/api'
import { billingKey, fetchBilling, plansOpen } from '@/lib/supplier/billing'
import {
  albumsKey, deletePortfolioItem, getAlbums, getPortfolio, isPublicPhoto, itemName, pollWhileProcessing, portfolioKey, reorderPortfolio, updatePortfolioItem,
  uploadPortfolioImage, type PortfolioItem, type PortfolioItemChanges,
} from '@/lib/supplier/portfolio-api'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { canUploadImage, IMAGE_ACCEPT, imagesNotAdded, isHeicFile, prepareImage } from '@/lib/supplier/prepare-image'
import { cn } from '@/lib/utils'

const formatBytes = (bytes: number) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(0)} KB`
  : `${(bytes / (1024 * 1024)).toFixed(2)} MB`
const control = 'h-11 min-w-11'

/** `preview` is a temporary browser link to the chosen file; null when the browser cannot show it (HEIC). */
type Upload = { file: File; preview: string | null; status: 'waiting' | 'uploading' | 'done' | 'failed'; error?: string }
const STATUS_TEXT: Record<Upload['status'], string> = { waiting: 'Waiting', uploading: 'Uploading…', done: 'Uploaded', failed: 'Failed' }

export function SupplierPortfolioPage() {
  const { active } = useActiveBusiness()
  const decisions = useBusiness(active?.id).data?.decisions ?? []
  const queryClient = useQueryClient()
  // Several files upload one after another; the server still takes one request per file.
  const [uploads, setUploads] = useState<Upload[]>([])
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [caption, setCaption] = useState('')
  const [altText, setAltText] = useState('')
  const [uploaded, setUploaded] = useState(0)
  const [rightsAttested, setRightsAttested] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; caption: string; alt: string } | null>(null)
  const [deleting, setDeleting] = useState<PortfolioItem | null>(null)
  const [videoOpen, setVideoOpen] = useState(false)
  const [sharing, setSharing] = useState<string | null>(null)
  const [moved, setMoved] = useState('')
  const itemsQuery = useQuery({
    queryKey: portfolioKey(active?.id ?? ''),
    queryFn: () => getPortfolio(active!.id),
    enabled: !!active?.id,
    refetchInterval: (query) => pollWhileProcessing(query.state.data),
  })
  const entitlementQuery = useQuery({
    queryKey: entitlementsKey(active?.id ?? ''),
    queryFn: () => getEntitlements(active!.id),
    enabled: !!active?.id,
  })
  const albumsQuery = useQuery({ queryKey: albumsKey(active?.id ?? ''), queryFn: () => getAlbums(active!.id), enabled: !!active?.id })
  const albums = albumsQuery.data ?? []
  const items = itemsQuery.data ?? []
  // Only null means unlimited; a limit of 0 is a real limit. Undefined while loading.
  const max = entitlementQuery.data?.limits.portfolio_photos.max
  // The server counts visible and hidden-by-plan photos; photos the supplier hid do not count.
  const used = entitlementQuery.data?.limits.portfolio_photos.used ?? items.filter((item) => item.visibility !== 'hidden').length
  const full = typeof max === 'number' && used >= max
  // Photos in albums linked to a service have their own allowance; shown once the business uses it.
  const catalog = entitlementQuery.data?.limits.catalog_photos
  // "See plans" only when paid plans can be bought, as on the dashboard (UpgradeBand).
  const billingQuery = useQuery({ queryKey: billingKey(active?.id ?? ''), queryFn: () => fetchBilling(active!.id), enabled: !!active?.id && full })
  // A failed photo stays in the batch, so uploading again retries it.
  const waiting = uploads.filter((upload) => upload.status === 'waiting' || upload.status === 'failed')
  useLeaveWarning(uploading || waiting.length > 0)
  // Changes wait for the fresh list, so the next move starts from the real order. A refused change reloads it too:
  // the photo may be gone in another window.
  const refresh = async () => {
    if (!active?.id) return
    // The business too: deleting a removed photo ends the decision about it. Its key covers the plan limits.
    await Promise.all([portfolioKey(active.id), businessKey(active.id), albumsKey(active.id)].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  }
  const update = useMutation({
    mutationFn: ({ item, changes }: { item: PortfolioItem; changes: PortfolioItemChanges }) =>
      updatePortfolioItem(active!.id, item.id, changes),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (itemId: string) => deletePortfolioItem(active!.id, itemId),
    onSuccess: () => setDeleting(null),
    onSettled: refresh,
  })
  const reorder = useMutation({
    mutationFn: (ids: string[]) => reorderPortfolio(active!.id, ids),
    onSettled: refresh,
  })
  // Per-card busy state: only the card being changed waits.
  const updating = (item: PortfolioItem) => update.isPending && update.variables?.item.id === item.id

  function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])]
    event.target.value = ''
    addFiles(chosen)
  }

  // Always handled here: a file the page does not take would open in the browser and leave the page.
  function dropFiles(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    if (!uploading && event.dataTransfer.files.length > 0) addFiles([...event.dataTransfer.files])
  }

  function addFiles(chosen: File[]) {
    const refused = chosen.filter((file) => !canUploadImage(file))
    setLocalError(refused.length ? imagesNotAdded(refused) : null)
    const fresh = chosen.filter((file) => !refused.includes(file)).map((file): Upload => ({ file, preview: isHeicFile(file) ? null : URL.createObjectURL(file), status: 'waiting' }))
    setUploaded(0)
    setUploads((all) => [...all.filter((upload) => upload.status !== 'done'), ...fresh])
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (waiting.length === 0) { setLocalError('Choose an image to upload.'); return }
    if (!rightsAttested) { setLocalError('Confirm that you own or may use this work and have consent from the people shown to publish it.'); return }
    if (typeof max === 'number' && used + waiting.length > max) {
      setLocalError(`Your plan allows ${max} photos. You can add ${Math.max(0, max - used)} more.`)
      return
    }
    setLocalError(null)
    setUploaded(0)
    setUploading(true)
    let failed = 0
    for (const upload of waiting) {
      setUploads((all) => all.map((entry) => (entry.file === upload.file ? { ...entry, status: 'uploading', error: undefined } : entry)))
      try {
        await uploadPortfolioImage(active!.id, await prepareImage(upload.file), caption.trim(), altText.trim(), rightsAttested)
        setUploads((all) => all.map((entry) => (entry.file === upload.file ? { ...entry, status: 'done' } : entry)))
      } catch (error) {
        failed += 1
        // The server takes 10 uploads a minute: keep the rest ready instead of failing them one by one.
        if (toApiError(error).status === 429) {
          setUploads((all) => all.map((entry) => (entry.file === upload.file ? { ...entry, status: 'waiting' } : entry)))
          setLocalError('You can upload 10 photos a minute. Wait a minute, then upload the rest.')
          break
        }
        setUploads((all) => all.map((entry) => (entry.file === upload.file ? { ...entry, status: 'failed', error: withFieldMessage(error).message } : entry)))
      }
    }
    setUploading(false)
    if (failed === 0) {
      // They are in "Your photos" now; a second copy here would only push that list down.
      setUploads([])
      setUploaded(waiting.length)
      setCaption('')
      setAltText('')
      setRightsAttested(false)
    }
    refresh()
  }

  function saveDetails(event: FormEvent<HTMLFormElement>, item: PortfolioItem) {
    event.preventDefault()
    if (!editing) return
    update.mutate(
      { item, changes: { caption: editing.caption.trim() || null, alt_text: editing.alt.trim() || null } },
      { onSuccess: () => setEditing(null) },
    )
  }

  function move(item: PortfolioItem, target: number) {
    const index = items.findIndex((candidate) => candidate.id === item.id)
    if (reorder.isPending || index === target || target < 0 || target >= items.length) return
    const next = items.filter((entry) => entry !== items[index])
    next.splice(target, 0, items[index])
    reorder.mutate(next.map((entry) => entry.id), { onSuccess: () => setMoved(`${itemName(item, index)} moved to position ${target + 1} of ${items.length}.`) })
  }

  if (!active) return <AddBusiness />

  return (
    <div className="grid gap-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Manage photos</h2>
        <p className="mt-1 text-sm text-muted-foreground">Show your best work. Only the web copies are public; your original files stay private.</p>
      </header>

      {/* Invitations first, so a collaboration notice lands on them (WP-2.17); nothing shows when there are none. */}
      <CollaborationsSection businessId={active.id} />

      <SectionCard id="portfolio-upload" title="Add portfolio photos" description="JPEG, PNG, WebP or HEIC, up to 50 MB each. We compress them for the web automatically.">
        <p className="mb-4 text-sm"><strong>{used}</strong> of {max ?? '—'} photos used</p>
        {typeof max === 'number' && max > 0 && <div className="mb-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (used / max) * 100)}%` }} /></div>}
        {catalog && catalog.used > 0 && (
          <div className="mt-4 mb-2">
            <p className="mb-2 text-sm"><strong>{catalog.used}</strong> of {catalog.max ?? '—'} catalog item photos used</p>
            {typeof catalog.max === 'number' && catalog.max > 0 && <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (catalog.used / catalog.max) * 100)}%` }} /></div>}
            {typeof catalog.max === 'number' && catalog.used >= catalog.max && <p className="mt-2 text-sm text-muted-foreground">You've used all {catalog.max} catalog item photo spaces. Move or remove one in an album linked to a service to add another.</p>}
          </div>
        )}
        <p className="mb-5 text-xs text-muted-foreground">Video links count toward this limit too. Photos you hide do not count.</p>
        <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-1.5">
            <Label htmlFor="portfolio-image">Image files</Label>
            {/* The real file input lies invisibly over the whole area, so tap, keyboard and screen readers work as usual. */}
            <div
              onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={dropFiles}
              className={cn('relative grid min-h-36 place-content-center justify-items-center gap-2 rounded-lg border-2 border-dashed border-input p-4 text-center text-sm transition-colors has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
                dragging ? 'border-primary bg-brand-subtle' : uploading ? 'opacity-50' : 'hover:bg-muted/50')}
            >
              <UploadIcon aria-hidden="true" className="size-6 text-muted-foreground" />
              <p aria-hidden="true"><span className="font-semibold text-brand-strong">Choose photos</span> or drag them here</p>
              <input id="portfolio-image" type="file" title="" multiple accept={IMAGE_ACCEPT} onChange={chooseFiles} disabled={uploading} className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:pointer-events-none" />
            </div>
            {uploads.length > 0 && (
              <ul aria-label="Selected photos" aria-live="polite" className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
                {uploads.map((upload, index) => (
                  <li key={upload.preview ?? `${upload.file.name}-${index}`} className="grid content-start gap-1">
                    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded bg-muted text-muted-foreground">
                      {upload.preview
                        ? <img src={upload.preview} alt={`Preview of ${upload.file.name}`} onLoad={(event) => URL.revokeObjectURL(event.currentTarget.src)} className="size-full object-cover" />
                        : 'Preview after upload'}
                    </div>
                    <span className="min-w-0 truncate">{upload.file.name} · {formatBytes(upload.file.size)}</span>
                    <span className={upload.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}>
                      {STATUS_TEXT[upload.status]}{upload.error ? `: ${upload.error}` : ''}
                    </span>
                    {!uploading && upload.status !== 'done' && (
                      <Button type="button" variant="outline" className="h-11 md:h-8" aria-label={`Do not upload ${upload.file.name}`} onClick={() => setUploads((all) => all.filter((entry) => entry !== upload))}>Remove</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="portfolio-caption">Caption (optional)</Label>
            <Input id="portfolio-caption" maxLength={300} value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="e.g. Debut at a garden venue" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="portfolio-alt">Describe the photo (recommended)</Label>
            <Input id="portfolio-alt" maxLength={300} value={altText} onChange={(event) => setAltText(event.target.value)} placeholder="e.g. Long table with white flowers and candles" />
            <p className="text-xs text-muted-foreground">The description helps blind customers and search. Caption and description apply to every photo in this batch. Edit each photo below afterwards.</p>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={rightsAttested} onChange={(event) => setRightsAttested(event.target.checked)} className="mt-1" />
            <span>I own or have permission to use these images, and I have consent from the people shown (for example, clients in before-and-after photos and identifiable guests) to publish them.</span>
          </label>
          <p role="status" className="text-sm empty:hidden">
            {uploaded > 0 && <>{uploaded === 1 ? '1 photo uploaded.' : `${uploaded} photos uploaded.`} <a href="#portfolio-gallery-heading" className="text-brand-strong underline">See your photos</a></>}
          </p>
          {localError && <p role="alert" className="text-sm text-destructive">{localError}</p>}
          {/* Subscription audit R4: say why the buttons are off and what to do; no countdown or pressure. */}
          {full && (
            <p id="portfolio-limit" className="rounded-md border border-border bg-muted/50 p-3 text-sm">
              You&apos;ve used all {max} photo and video slots on your plan. Remove or hide one to add another{plansOpen(billingQuery.data) && <>, or <Link href={`/supplier/${active.slug}/plan`} className="text-brand-strong underline">see plans</Link></>}.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-11" disabled={uploading || entitlementQuery.isLoading || full}>
              {uploading ? 'Uploading…' : waiting.length > 1 ? `Upload ${waiting.length} photos` : 'Upload photo'}
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={entitlementQuery.isLoading || full} onClick={() => setVideoOpen(true)}>
              <PlayIcon aria-hidden="true" /> Add video link
            </Button>
          </div>
        </form>
      </SectionCard>

      <PortfolioAlbums businessId={active.id} items={items} />

      <SectionCard id="portfolio-gallery" title="Your photos" description="Reorder photos, update visibility or remove an item. Pending images appear after processing finishes.">
        {itemsQuery.isPending ? <SkeletonPhotos label="Loading portfolio…" className="grid gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3" /> : !itemsQuery.data ? <FormAlert error={toApiError(itemsQuery.error)} onRetry={() => void itemsQuery.refetch()} /> : items.length === 0 ? <p className="text-sm text-muted-foreground">No portfolio photos yet.</p> : (
          <div className="grid gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item, index) => (
              <article key={item.id}>
                <div className="aspect-[4/3] overflow-hidden rounded-lg bg-muted">
                  {item.type === 'video_link' ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 bg-foreground text-sm text-white">
                      <PlayIcon aria-hidden="true" className="size-8" />
                      <span className="capitalize">{item.video?.provider ?? 'Video'} video</span>
                    </div>
                  ) : item.image.card?.url ? <FadeImage key={item.image.card.url} src={item.image.card.url} alt={item.alt_text ?? item.caption ?? 'Portfolio photo'} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{item.moderation_status === 'removed' ? 'Removed' : item.processing_status === 'failed' ? 'Processing failed' : 'Processing image…'}</div>}
                </div>
                <div className="grid gap-3 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{item.type === 'video_link' ? 'Video link' : `${item.processing_status === 'ready' ? 'Ready' : item.processing_status === 'failed' ? 'Failed' : 'Processing'} · ${formatBytes(item.size_bytes)}`}</span>
                    <span className="text-xs capitalize text-muted-foreground">{item.visibility.replaceAll('_', ' ')}</span>
                  </div>
                  {item.visibility === 'hidden_by_plan' && item.moderation_status !== 'removed' && (
                    <p className="rounded-md bg-muted px-2 py-1 text-xs">Over your plan's limit, so customers do not see it. Move it up to show it instead of the last one, or hide or delete another photo.</p>
                  )}
                  {/* An admin removed it (WP-2.11, M33). It stays private and still uses a slot until deleted. */}
                  {item.moderation_status === 'removed' && (
                    <div className="rounded-md bg-destructive/10 px-2 py-1 text-xs text-destructive">
                      <p className="font-semibold">Removed by foreventsPh and not shown publicly.</p>
                      {decisions.filter((decision) => decision.photo_id === item.id).map((decision) => (
                        <p key={decision.id} className="break-words">Reason: {decision.reason} <Link href={`/supplier/${active.slug}/dashboard`} className="font-semibold underline">Open the decision</Link></p>
                      ))}
                      <p>Deleting it frees the slot and ends any review.</p>
                    </div>
                  )}
                  {editing?.id === item.id ? (
                    <form className="grid gap-2" onSubmit={(event) => saveDetails(event, item)}>
                      <Label htmlFor={`caption-${item.id}`}>Caption</Label>
                      <Input id={`caption-${item.id}`} maxLength={300} value={editing.caption} onChange={(event) => setEditing({ ...editing, caption: event.target.value })} />
                      <Label htmlFor={`alt-${item.id}`}>Photo description</Label>
                      <Input id={`alt-${item.id}`} maxLength={300} value={editing.alt} onChange={(event) => setEditing({ ...editing, alt: event.target.value })} />
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" className={control} disabled={updating(item)}>{updating(item) ? 'Saving…' : 'Save'}</Button>
                        <Button type="button" variant="outline" className={control} onClick={() => setEditing(null)}>Cancel</Button>
                      </div>
                    </form>
                  ) : (
                    <p className="line-clamp-2 text-sm font-medium">{item.caption || item.alt_text || (item.type === 'video_link' ? 'Untitled video' : 'Untitled photo')}</p>
                  )}
                  {albums.length > 0 && (
                    <div className="grid gap-1">
                      <Label htmlFor={`album-${item.id}`}>Album</Label>
                      <select id={`album-${item.id}`} className={selectClass} value={item.album ?? ''} disabled={updating(item)} onChange={(event) => update.mutate({ item, changes: { album: event.target.value || null } })}>
                        <option value="">No album</option>
                        {albums.map((album) => <option key={album.id} value={album.id}>{album.title}</option>)}
                      </select>
                    </div>
                  )}
                  {/* Two fixed rows: what the photo shows, then its order and removal. */}
                  <div className="-ml-3 flex flex-wrap items-center gap-1">
                    {editing?.id !== item.id && (
                      <Button type="button" variant="ghost" className={control} onClick={() => setEditing({ id: item.id, caption: item.caption ?? '', alt: item.alt_text ?? '' })}>Edit details</Button>
                    )}
                    <Button type="button" variant="ghost" className={control} disabled={updating(item) || item.visibility === 'hidden_by_plan' || item.moderation_status === 'removed'} onClick={() => update.mutate({ item, changes: { visibility: item.visibility === 'visible' ? 'hidden' : 'visible' } })}>{item.visibility === 'visible' ? 'Hide' : item.visibility === 'hidden' ? 'Show' : 'Plan limit'}</Button>
                    {active.status === 'published' && isPublicPhoto(item) && (
                      <Button type="button" variant="ghost" className={control} onClick={() => setSharing(item.id)}>Share</Button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    {/* aria-disabled, not disabled: that would drop the keyboard focus on every move. */}
                    <div className="flex gap-1">
                      <Button type="button" variant="outline" size="icon" className={`${control} aria-disabled:opacity-50`} aria-disabled={index === 0 || reorder.isPending} onClick={() => move(item, index - 1)} aria-label={`Move ${itemName(item, index)} up`}><ArrowUpIcon aria-hidden="true" /></Button>
                      <Button type="button" variant="outline" size="icon" className={`${control} aria-disabled:opacity-50`} aria-disabled={index === items.length - 1 || reorder.isPending} onClick={() => move(item, index + 1)} aria-label={`Move ${itemName(item, index)} down`}><ArrowDownIcon aria-hidden="true" /></Button>
                      <Button type="button" variant="ghost" className={`${control} aria-disabled:opacity-50`} aria-disabled={index === 0 || reorder.isPending} onClick={() => move(item, 0)}>Move to first<span className="sr-only">: {itemName(item, index)}</span></Button>
                    </div>
                    <Button type="button" variant="ghost" className={`${control} text-destructive hover:bg-destructive/10 hover:text-destructive`} onClick={() => { remove.reset(); setDeleting(item) }}>Delete</Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <p role="status" className="sr-only">{moved}</p>
        {update.isError && <div className="mt-4"><FormAlert error={withFieldMessage(update.error)} /></div>}
        {reorder.isError && <div className="mt-4"><FormAlert error={withFieldMessage(reorder.error)} /></div>}
      </SectionCard>

      <VideoLinkDialog businessId={active.id} open={videoOpen} onOpenChange={setVideoOpen} onAdded={refresh} />

      {sharing && <ShareCardDialog slug={active.slug} photo={sharing} onClose={() => setSharing(null)} />}

      <Dialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this photo?</DialogTitle>
            <DialogDescription>{deleting?.caption || deleting?.alt_text || 'This photo'} is removed from your portfolio. This cannot be undone.{deleting?.moderation_status === 'removed' && ' foreventsPh can no longer review or restore it.'}</DialogDescription>
          </DialogHeader>
          {remove.isError && <FormAlert error={toApiError(remove.error)} />}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button type="button" variant="destructive" size="lg" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
              {remove.isPending ? 'Deleting…' : 'Delete photo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default SupplierPortfolioPage

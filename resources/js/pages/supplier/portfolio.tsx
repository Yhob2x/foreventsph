import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownIcon, ArrowUpIcon, DragIcon, PlayIcon, UploadIcon } from 'dafyn'
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { AddBusiness } from '@/components/supplier/add-business'
import { CollaborationsSection } from '@/components/supplier/collaborations-section'
import { PortfolioAlbums, selectClass } from '@/components/supplier/portfolio-albums'
import { PhotoOrder } from '@/components/supplier/photo-order'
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
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const formatBytes = (bytes: number) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(0)} KB`
  : `${(bytes / (1024 * 1024)).toFixed(2)} MB`
const control = 'h-11 min-w-11'

/** `preview` is a temporary browser link to the chosen file; null when the browser cannot show it (HEIC). */
type Upload = { file: File; preview: string | null; status: 'waiting' | 'uploading' | 'done' | 'failed'; /** Percent sent to the server. */ progress?: number; error?: string }
/** The server takes 10 uploads a minute. */
const LIMIT_WAIT = 60_000
const STATUS_TEXT: Record<Upload['status'], string> = { waiting: 'Waiting', uploading: 'Uploading…', done: 'Uploaded', failed: 'Failed' }

export function SupplierPortfolioPage() {
  const { active } = useActiveBusiness()
  const decisions = useBusiness(active?.id).data?.decisions ?? []
  const queryClient = useQueryClient()
  // Several files upload one after another; the server still takes one request per file.
  const [uploads, setUploads] = useState<Upload[]>([])
  const [uploading, setUploading] = useState(false)
  /** Waiting for the server's upload limit; `uploading` stays true. */
  const [paused, setPaused] = useState(false)
  const left = useRef(false)
  useEffect(() => {
    left.current = false
    return () => { left.current = true }
  }, [])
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
  const [arranging, setArranging] = useState(false)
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
  const edited = editing && items.find((item) => item.id === editing.id)
  const detailsDirty = !!edited && (editing.caption !== (edited.caption ?? '') || editing.alt !== (edited.alt_text ?? ''))
  useLeaveWarning(uploading || waiting.length > 0 || detailsDirty)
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
    onSuccess: () => { setDeleting(null); toast('Photo deleted.') },
    onSettled: refresh,
  })
  // The new order shows at once; a refused one goes back to how it was.
  const reorder = useMutation({
    mutationFn: ({ next }: { next: PortfolioItem[]; note: string }) => reorderPortfolio(active!.id, next.map((entry) => entry.id)),
    onMutate: async ({ next }) => {
      const key = portfolioKey(active!.id)
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<PortfolioItem[]>(key)
      queryClient.setQueryData(key, next)
      return before
    },
    onSuccess: (_done, { note }) => toast(note),
    onError: (error, _next, before) => {
      queryClient.setQueryData(portfolioKey(active!.id), before)
      toast(`The order was not saved. ${withFieldMessage(error).message}`, { tone: 'error' })
    },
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

  async function uploadBatch(batch: Upload[]) {
    if (batch.length === 0) { setLocalError('Choose an image to upload.'); return }
    if (!rightsAttested) { setLocalError('Confirm that you own or may use this work and have consent from the people shown to publish it.'); return }
    if (typeof max === 'number' && used + batch.length > max) {
      setLocalError(`Your plan allows ${max} photos. You can add ${Math.max(0, max - used)} more.`)
      return
    }
    setLocalError(null)
    setUploaded(0)
    setUploading(true)
    const change = (file: File, changes: Partial<Upload>) => setUploads((all) => all.map((entry) => (entry.file === file ? { ...entry, ...changes } : entry)))
    let done = 0
    let waited = false
    const rest = [...batch]
    // Who leaves the page gives up the rest: nothing may appear in the portfolio unseen.
    while (rest.length > 0 && !left.current) {
      const { file } = rest[0]
      change(file, { status: 'uploading', progress: 0, error: undefined })
      try {
        await uploadPortfolioImage(active!.id, await prepareImage(file), caption.trim(), altText.trim(), rightsAttested, (progress) => change(file, { progress }))
        change(file, { status: 'done' })
        done += 1
        waited = false
      } catch (error) {
        if (toApiError(error).status === 429) {
          change(file, { status: 'waiting' })
          // Still refused after the wait, for example by uploads in another window: keep the rest ready.
          if (waited) {
            setLocalError('You can upload 10 photos a minute. Wait a minute, then upload the rest.')
            break
          }
          waited = true
          setPaused(true)
          await new Promise((resolve) => setTimeout(resolve, LIMIT_WAIT))
          setPaused(false)
          continue
        }
        change(file, { status: 'failed', error: withFieldMessage(error).message })
      }
      rest.shift()
    }
    setUploading(false)
    setUploaded(done)
    if (done === waiting.length) {
      // They are in "Your photos" now; a second copy here would only push that list down.
      setUploads([])
      setCaption('')
      setAltText('')
      setRightsAttested(false)
    }
    void refresh()
  }

  function saveDetails(event: FormEvent<HTMLFormElement>, item: PortfolioItem) {
    event.preventDefault()
    if (!editing) return
    update.mutate(
      { item, changes: { caption: editing.caption.trim() || null, alt_text: editing.alt.trim() || null } },
      { onSuccess: () => { setEditing(null); toast('Photo details saved.') } },
    )
  }

  function move(item: PortfolioItem, target: number) {
    const index = items.findIndex((candidate) => candidate.id === item.id)
    if (reorder.isPending || index === target || target < 0 || target >= items.length) return
    const next = items.filter((entry) => entry !== items[index])
    next.splice(target, 0, items[index])
    reorder.mutate({ next, note: `${itemName(item, index)} moved to position ${target + 1} of ${items.length}.` })
  }

  if (!active) return <AddBusiness />

  return (
    <div className="grid grid-cols-1 gap-6">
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
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void uploadBatch(waiting) }}>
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
                    {upload.status === 'uploading' && (
                      <span aria-hidden="true" className="flex items-center gap-2 tabular-nums">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${upload.progress ?? 0}%` }} /></span>
                        {upload.progress ?? 0}%
                      </span>
                    )}
                    {!uploading && upload.status === 'failed' && (
                      <Button type="button" variant="outline" className="h-11 px-3 md:h-8" aria-label={`Try ${upload.file.name} again`} onClick={() => void uploadBatch([upload])}>Try again</Button>
                    )}
                    {!uploading && upload.status !== 'done' && (
                      <Button type="button" variant="ghost" className="h-11 px-3 md:h-8" aria-label={`Do not upload ${upload.file.name}`} onClick={() => setUploads((all) => all.filter((entry) => entry !== upload))}>Remove</Button>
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
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={rightsAttested} onChange={(event) => setRightsAttested(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
            <span>I own or have permission to use these images, and I have consent from the people shown (for example, clients in before-and-after photos and identifiable guests) to publish them.</span>
          </label>
          <p role="status" className="text-sm empty:hidden">
            {paused && 'You can upload 10 photos a minute. The rest continue by themselves in a minute. Keep this page open.'}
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
              {paused ? 'Waiting…' : uploading ? 'Uploading…' : waiting.length > 1 ? `Upload ${waiting.length} photos` : 'Upload photo'}
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={entitlementQuery.isLoading || full} onClick={() => setVideoOpen(true)}>
              <PlayIcon aria-hidden="true" /> Add video link
            </Button>
          </div>
        </form>
      </SectionCard>

      <PortfolioAlbums businessId={active.id} items={items} />

      <SectionCard id="portfolio-gallery" title="Your photos" description="Customers see your photos in this order. Put your best work first.">
        {itemsQuery.isPending ? <SkeletonPhotos label="Loading portfolio…" className="grid gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3" /> : !itemsQuery.data ? <FormAlert error={toApiError(itemsQuery.error)} onRetry={() => void itemsQuery.refetch()} /> : items.length === 0 ? <p className="text-sm text-muted-foreground">No photos yet. <a href="#portfolio-upload-heading" className="font-semibold text-brand-strong underline">Add your first photos</a> above.</p> : (
          <>
          {items.length > 1 && (
            <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button type="button" variant={arranging ? 'default' : 'outline'} className="h-11" onClick={() => setArranging(!arranging)}>{arranging ? 'Done' : <><DragIcon aria-hidden="true" /> Change order</>}</Button>
              {arranging && <p className="text-sm text-muted-foreground">Drag a photo by its handle to a new place. Each move is saved right away.</p>}
            </div>
          )}
          {arranging && items.length > 1 ? <PhotoOrder items={items} busy={reorder.isPending} onMove={move} /> : (
          <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 sm:gap-y-8 xl:grid-cols-3">
            {items.map((item, index) => (
              // On phones a small photo beside its name, so a long list stays short.
              <article key={item.id} className="grid grid-cols-[6rem_minmax(0,1fr)] content-start gap-3 border-t border-border pt-6 first:border-0 first:pt-0 sm:grid-cols-1 sm:border-0 sm:pt-0">
                <div className="aspect-[4/3] self-start overflow-hidden rounded-lg bg-muted">
                  {item.type === 'video_link' ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 bg-foreground text-sm text-white">
                      <PlayIcon aria-hidden="true" className="size-8" />
                      <span className="capitalize">{item.video?.provider ?? 'Video'} video</span>
                    </div>
                  ) : item.image.card?.url ? <FadeImage key={item.image.card.url} src={item.image.card.url} alt={item.alt_text ?? item.caption ?? 'Portfolio photo'} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{item.moderation_status === 'removed' ? 'Removed' : item.processing_status === 'failed' ? 'Processing failed' : 'Processing image…'}</div>}
                </div>
                <div className="grid content-start gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{item.type === 'video_link' ? 'Video link' : `${item.processing_status === 'ready' ? 'Ready' : item.processing_status === 'failed' ? 'Failed' : 'Processing'} · ${formatBytes(item.size_bytes)}`}</span>
                    <span className="text-xs capitalize text-muted-foreground">{item.visibility.replaceAll('_', ' ')}</span>
                  </div>
                  {editing?.id !== item.id && <p className="line-clamp-2 text-sm font-medium break-words">{item.caption || item.alt_text || (item.type === 'video_link' ? 'Untitled video' : 'Untitled photo')}</p>}
                </div>
                <div className="col-span-full grid gap-3">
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
                  {editing?.id === item.id && (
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
                  )}
                  {update.isError && update.variables.item.id === item.id && <FormAlert error={withFieldMessage(update.error)} />}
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
          </>
        )}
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

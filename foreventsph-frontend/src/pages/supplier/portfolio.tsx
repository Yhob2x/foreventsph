import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { FormAlert } from '@/components/auth/form-alert'
import { SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { toApiError } from '@/lib/api'
import { getEntitlements, entitlementsKey } from '@/lib/supplier/api'
import {
  deletePortfolioItem, getPortfolio, portfolioKey, reorderPortfolio, updatePortfolioItem,
  uploadPortfolioImage, type PortfolioItem, type PortfolioItemChanges,
} from '@/lib/supplier/portfolio-api'
import { usePageTitle } from '@/hooks/use-page-title'
import { IMAGE_ACCEPT, isHeicFile, prepareImage } from '@/lib/supplier/prepare-image'

const MAX_BYTES = 50 * 1024 * 1024
const accepted = ['image/jpeg', 'image/png', 'image/webp']
const formatBytes = (bytes: number) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(0)} KB`
  : `${(bytes / (1024 * 1024)).toFixed(2)} MB`

export function SupplierPortfolioPage() {
  usePageTitle('Portfolio')
  const { active } = useActiveBusiness()
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [caption, setCaption] = useState('')
  const [altText, setAltText] = useState('')
  const [rightsAttested, setRightsAttested] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const itemsQuery = useQuery({
    queryKey: portfolioKey(active?.id ?? ''),
    queryFn: () => getPortfolio(active!.id),
    enabled: !!active?.id,
    refetchInterval: (query) => query.state.data?.some((item) => item.processing_status === 'pending' || item.processing_status === 'processing') ? 2500 : false,
  })
  const entitlementQuery = useQuery({
    queryKey: entitlementsKey(active?.id ?? ''),
    queryFn: () => getEntitlements(active!.id),
    enabled: !!active?.id,
  })
  const items = itemsQuery.data ?? []
  const max = entitlementQuery.data?.limits.portfolio_photos.max ?? 0
  const used = entitlementQuery.data?.limits.portfolio_photos.used ?? items.length
  const storageBytes = items.reduce((total, item) => total + item.size_bytes, 0)
  const refresh = () => {
    if (!active?.id) return
    void queryClient.invalidateQueries({ queryKey: portfolioKey(active.id) })
    void queryClient.invalidateQueries({ queryKey: entitlementsKey(active.id) })
  }
  const upload = useMutation({
    mutationFn: async () => uploadPortfolioImage(active!.id, await prepareImage(file!), caption.trim(), altText.trim(), rightsAttested),
    onSuccess: () => { setFile(null); setCaption(''); setAltText(''); setRightsAttested(false); setLocalError(null); refresh() },
  })
  const update = useMutation({
    mutationFn: ({ item, changes }: { item: PortfolioItem; changes: PortfolioItemChanges }) =>
      updatePortfolioItem(active!.id, item.id, changes),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: (itemId: string) => deletePortfolioItem(active!.id, itemId),
    onSuccess: refresh,
  })
  const reorder = useMutation({
    mutationFn: (ids: string[]) => reorderPortfolio(active!.id, ids),
    onSuccess: refresh,
  })

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null
    setLocalError(null)
    if (next && !accepted.includes(next.type) && !isHeicFile(next)) {
      setLocalError('Choose a JPEG, PNG, WebP or HEIC image.')
      setFile(null)
    } else if (next && next.size > MAX_BYTES) {
      setLocalError('The image must be 50 MB or smaller.')
      setFile(null)
    } else setFile(next)
    event.target.value = ''
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) { setLocalError('Choose an image to upload.'); return }
    if (!rightsAttested) { setLocalError('Confirm that you have the rights and required consent to use this image.'); return }
    if (max > 0 && used >= max) { setLocalError(`Your plan allows ${max} photos.`); return }
    upload.mutate()
  }

  function editDetails(item: PortfolioItem) {
    const nextCaption = window.prompt('Photo caption', item.caption ?? '')
    if (nextCaption === null) return
    const nextAlt = window.prompt('Alternative text', item.alt_text ?? '')
    if (nextAlt === null) return
    update.mutate({ item, changes: { caption: nextCaption.trim() || null, alt_text: nextAlt.trim() || null } })
  }

  function move(item: PortfolioItem, direction: -1 | 1) {
    const index = items.findIndex((candidate) => candidate.id === item.id)
    const next = [...items]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    reorder.mutate(next.map((entry) => entry.id))
  }

  if (!active) return <p className="py-8 text-sm text-muted-foreground">Select a business to manage its portfolio.</p>

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        {active && (
          <Link to={`/supplier/${active.slug}`} className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft aria-hidden="true" className="size-4" /> Back to profile
          </Link>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">Portfolio</h1>
        <p className="mt-1 text-sm text-muted-foreground">Showcase your event work with optimized images. Your original uploads stay private.</p>
      </header>

      <SectionCard id="portfolio-upload" title="Add portfolio photo" description="JPEG, PNG, WebP or HEIC, up to 50 MB. We compress it for the web automatically.">
        <div className="mb-4 flex flex-wrap gap-4 text-sm">
          <span><strong>{used}</strong> of {max === 0 ? '—' : max} photos used</span>
          <span><strong>{formatBytes(storageBytes)}</strong> original storage used</span>
        </div>
        {max > 0 && <div className="mb-5 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (used / max) * 100)}%` }} /></div>}
        <form className="grid gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor="portfolio-image">Image file</Label>
            <Input id="portfolio-image" type="file" accept={IMAGE_ACCEPT} onChange={chooseFile} />
            {file && <p className="text-xs text-muted-foreground">{file.name} · {formatBytes(file.size)}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="portfolio-caption">Caption (optional)</Label>
            <Input id="portfolio-caption" maxLength={300} value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="e.g. Garden wedding reception" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="portfolio-alt">Alternative text (recommended)</Label>
            <Input id="portfolio-alt" maxLength={300} value={altText} onChange={(event) => setAltText(event.target.value)} placeholder="Describe what is visible in the photo" />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={rightsAttested} onChange={(event) => setRightsAttested(event.target.checked)} className="mt-1" />
            <span>I own or have permission to use this image, including consent from identifiable event attendees where required.</span>
          </label>
          {localError && <p role="alert" className="text-sm text-destructive">{localError}</p>}
          {upload.isError && <FormAlert error={toApiError(upload.error)} />}
          <div><Button type="submit" disabled={upload.isPending || entitlementQuery.isLoading || (max > 0 && used >= max)}>{upload.isPending ? 'Uploading…' : 'Upload photo'}</Button></div>
        </form>
      </SectionCard>

      <SectionCard id="portfolio-gallery" title="Your photos" description="Reorder photos, update visibility or remove an item. Pending images appear after processing finishes.">
        {itemsQuery.isLoading ? <p className="text-sm text-muted-foreground">Loading portfolio…</p> : itemsQuery.isError ? <FormAlert error={toApiError(itemsQuery.error)} /> : items.length === 0 ? <p className="text-sm text-muted-foreground">No portfolio photos yet.</p> : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item, index) => (
              <article key={item.id} className="overflow-hidden rounded-lg border border-border">
                <div className="aspect-[4/3] bg-muted">
                  {item.image.card?.url ? <img src={item.image.card.url} alt={item.alt_text ?? item.caption ?? 'Portfolio photo'} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{item.processing_status === 'failed' ? 'Processing failed' : 'Processing image…'}</div>}
                </div>
                <div className="grid gap-3 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{item.processing_status === 'ready' ? 'Ready' : item.processing_status === 'failed' ? 'Failed' : 'Processing'} · {formatBytes(item.size_bytes)}</span>
                    <span className="text-xs capitalize text-muted-foreground">{item.visibility.replaceAll('_', ' ')}</span>
                  </div>
                  <p className="line-clamp-2 text-sm font-medium">{item.caption || item.alt_text || 'Untitled photo'}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={index === 0 || reorder.isPending} onClick={() => move(item, -1)} aria-label="Move photo up">↑</Button>
                    <Button type="button" size="sm" variant="outline" disabled={index === items.length - 1 || reorder.isPending} onClick={() => move(item, 1)} aria-label="Move photo down">↓</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => editDetails(item)}>Edit details</Button>
                    <Button type="button" size="sm" variant="outline" disabled={update.isPending || item.visibility === 'hidden_by_plan'} onClick={() => update.mutate({ item, changes: { visibility: item.visibility === 'visible' ? 'hidden' : 'visible' } })}>{item.visibility === 'visible' ? 'Hide' : item.visibility === 'hidden' ? 'Show' : 'Plan limit'}</Button>
                    <Button type="button" size="sm" variant="destructive" disabled={remove.isPending} onClick={() => { if (window.confirm('Delete this portfolio photo?')) remove.mutate(item.id) }}>Delete</Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        {update.isError && <div className="mt-4"><FormAlert error={toApiError(update.error)} /></div>}
        {remove.isError && <div className="mt-4"><FormAlert error={toApiError(remove.error)} /></div>}
        {reorder.isError && <div className="mt-4"><FormAlert error={toApiError(reorder.error)} /></div>}
      </SectionCard>
    </div>
  )
}

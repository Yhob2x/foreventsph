import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { DownloadIcon, LinkIcon, ShareIcon } from 'dafyn'
import { useEffect, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { discoveryKeys, getSupplier } from '@/lib/public/discovery'
import { copyToClipboard } from '@/lib/public/share'
import { downloadBlob, fetchShareCard, shareCardLink, SHARE_TEMPLATES, type ShareChoice, type ShareTemplate } from '@/lib/supplier/share-card'
import { cn } from '@/lib/utils'

const option = 'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring cursor-pointer border'

/**
 * Share cards for a supplier's own profile or one work: pick a design and a photo, then download, share or
 * copy the link. The picture shown is the one people get, drawn by the server from the public profile.
 */
export function ShareCardDialog({ slug, photo, onClose }: { slug: string; /** Share this work; the whole profile without it. */ photo?: string; onClose: () => void }) {
  const [chosenTemplate, setTemplate] = useState<ShareTemplate | null>(null)
  const [chosenPhoto, setPhoto] = useState<string | null>(photo ?? null)
  const [note, setNote] = useState('')
  const [downloading, setDownloading] = useState(false)
  // Always fresh: a photo hidden a moment ago must not be offered.
  const supplier = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug), refetchOnMount: 'always' })

  const photos = (supplier.data?.portfolio ?? []).filter((item) => item.id && item.type === 'image' && item.image_url)
  const template = chosenTemplate ?? supplier.data?.share_template ?? 'editorial'
  const choice: ShareChoice = { slug, template, ...(photo ? { photo: chosenPhoto ?? photo } : chosenPhoto ? { feature: chosenPhoto } : {}) }
  const card = useQuery({
    queryKey: ['share-card', choice],
    queryFn: () => fetchShareCard(choice, 'jpg'),
    enabled: supplier.isSuccess,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  })
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!card.data) return
    const url = URL.createObjectURL(card.data)
    // The object URL is an outside resource: made and revoked here, so its state is set here too.
    // oxlint-disable-next-line react/set-state-in-effect
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [card.data])

  const name = supplier.data?.name ?? 'Supplier'
  const link = shareCardLink(choice)
  const updating = supplier.isPending || card.isFetching
  const ready = card.isSuccess && !card.isPlaceholderData
  const failed = supplier.error ?? card.error
  const pick = (change: () => void) => {
    setNote('')
    change()
  }

  async function download() {
    setNote('')
    setDownloading(true)
    try {
      downloadBlob(await fetchShareCard(choice, 'png'), `${slug}-${photo ? 'work' : 'profile'}-${template}.png`)
      setNote('Image downloaded.')
    } catch (error) {
      setNote(toApiError(error).message)
    } finally {
      setDownloading(false)
    }
  }

  async function share() {
    if (!card.data) return
    setNote('')
    const title = `${name} on foreventsPh`
    const files = [new File([card.data], `${slug}.jpg`, { type: 'image/jpeg' })]
    // Many apps drop `url` when a picture comes with it, so the link goes into the text.
    const data: ShareData = navigator.canShare?.({ files }) ? { files, title, text: `${title}\n${link}` } : { title, url: link }
    try {
      await navigator.share(data)
    } catch (error) {
      // Closing the share sheet is not an error.
      if ((error as Error).name !== 'AbortError') setNote('Sharing did not work here. Download the image or copy the link.')
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{photo ? 'Share this work' : 'Share your profile'}</DialogTitle>
          <DialogDescription>Choose a design and a photo. Everything on the card comes from your public profile.</DialogDescription>
        </DialogHeader>

        <div aria-busy={updating} className="relative aspect-[1200/630] w-full overflow-hidden rounded-lg border border-border bg-muted">
          {preview && !failed && (
            <img src={preview} width={1200} height={630} alt={`Share card for ${name}, ${template} design`} className={cn('size-full object-contain transition-opacity', updating && 'opacity-50')} />
          )}
          <p role="status" className={updating ? 'absolute inset-0 flex items-center justify-center text-sm font-semibold' : 'sr-only'}>
            {updating ? 'Making your card…' : ready ? 'Card ready' : ''}
          </p>
        </div>
        {failed && (
          <FormAlert
            error={toApiError(failed)}
            onRetry={() => void (supplier.isError ? supplier.refetch() : card.refetch())}
          />
        )}

        <fieldset>
          <legend className="mb-2 font-semibold">Design</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {SHARE_TEMPLATES.map(({ key, label, hint }) => (
              <label key={key} className={cn(option, 'flex min-h-11 flex-col justify-center rounded-lg px-3 py-2', template === key ? 'border-primary bg-brand-subtle ring-1 ring-primary' : 'border-border hover:bg-muted')}>
                <input type="radio" name="share-template" value={key} checked={template === key} onChange={() => pick(() => setTemplate(key))} className="sr-only" />
                <span className="font-semibold">{label}</span>
                <span className="text-xs text-muted-foreground">{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {photos.length > 1 && (
          <fieldset className="min-w-0">
            <legend className="mb-2 font-semibold">{photo ? 'Work to share' : 'Photo to feature'}</legend>
            <div className="flex gap-2 overflow-x-auto p-1">
              {!photo && (
                <label className={cn(option, 'flex h-16 w-20 shrink-0 items-center justify-center rounded text-center text-xs font-semibold', chosenPhoto === null ? 'border-primary bg-brand-subtle ring-2 ring-primary' : 'border-border hover:bg-muted')}>
                  <input type="radio" name="share-photo" checked={chosenPhoto === null} onChange={() => pick(() => setPhoto(null))} className="sr-only" />
                  Most liked
                </label>
              )}
              {photos.map((item, index) => (
                <label key={item.id} className={cn(option, 'h-16 w-20 shrink-0 overflow-hidden rounded', chosenPhoto === item.id ? 'border-primary ring-2 ring-primary' : 'border-border')}>
                  <input type="radio" name="share-photo" checked={chosenPhoto === item.id} onChange={() => pick(() => setPhoto(item.id!))} className="sr-only" />
                  <img src={item.image_url!} srcSet={item.srcset ?? undefined} sizes="80px" alt={item.caption || item.alt_text || `Photo ${index + 1}`} loading="lazy" decoding="async" className="size-full object-cover" />
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="grid gap-2 sm:flex sm:flex-wrap">
          {'share' in navigator && (
            <Button type="button" size="lg" disabled={!ready} onClick={() => void share()}><ShareIcon aria-hidden="true" /> Share</Button>
          )}
          <Button type="button" size="lg" variant={'share' in navigator ? 'outline' : 'default'} disabled={!ready || downloading} onClick={() => void download()}>
            <DownloadIcon aria-hidden="true" /> {downloading ? 'Preparing…' : 'Download image'}
          </Button>
          <Button type="button" size="lg" variant="outline" disabled={!supplier.isSuccess} onClick={async () => setNote((await copyToClipboard(link)) ? 'Link copied' : 'Copy failed')}>
            <LinkIcon aria-hidden="true" /> Copy link
          </Button>
          {supplier.isSuccess && (
            <Button asChild size="lg" variant="outline">
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer">Post to Facebook</a>
            </Button>
          )}
        </div>
        {/* Always mounted so screen readers announce the text when it changes. */}
        <p role="status" className="min-h-5 text-sm text-muted-foreground">{note}</p>
        <p className="text-xs text-muted-foreground">For Messenger, copy the link and paste it in a chat: the card shows as its preview.</p>
      </DialogContent>
    </Dialog>
  )
}

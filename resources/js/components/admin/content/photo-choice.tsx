import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Pagination } from '@/components/admin/list-states'
import { QueueSearch } from '@/components/admin/queue-search'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { contentKey, listContentPhotos, type ContentDesign, type ContentDetail, type ContentPhoto } from '@/lib/admin/content-api'
import { toApiError } from '@/lib/api'

type Chosen = ContentDesign['photos'][number]
const SLIDERS = [['x', 'Left to right', 0, 1, 0.05], ['y', 'Top to bottom', 0, 1, 0.05], ['zoom', 'Zoom', 1, 3, 0.1]] as const

function PhotoDialog({ content, taken, onChoose, onClose }: { content: ContentDetail; taken: string[]; onChoose: (photo: ContentPhoto) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const photos = useQuery({ queryKey: [...contentKey, 'photos', content.id, q, page], queryFn: () => listContentPhotos(content.id, q, page), placeholderData: keepPreviousData })
  const ofOne = content.facts.shape === 'supplier'
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Choose a photo</DialogTitle>
          <DialogDescription>{ofOne ? 'Public portfolio photos of this business.' : 'Public portfolio photos of businesses that agreed to be shown. The business is named beside its photo.'}</DialogDescription>
        </DialogHeader>
        {!ofOne && <label className="grid gap-1.5 text-sm"><span className="font-medium">Search by business</span><QueueSearch value={q} onSearch={(text) => { setQ(text); setPage(1) }} /></label>}
        {photos.isError && <FormAlert error={toApiError(photos.error)} onRetry={() => void photos.refetch()} />}
        {photos.isPending && <SkeletonPanel label="Loading photos…" />}
        {photos.data?.data.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No photos to choose from.</p>}
        {!!photos.data?.data.length && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.data.data.map((photo, i) => (
              <li key={photo.id}>
                <button type="button" disabled={taken.includes(photo.id)} onClick={() => onChoose(photo)} aria-label={`Photo ${i + 1} by ${photo.business}${photo.album ? `, ${photo.album}` : ''}`}
                  className="grid w-full gap-1 rounded-lg text-left text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40">
                  <FadeImage src={photo.url} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-lg bg-muted object-cover" />
                  <span className="truncate">{photo.business}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.data && <Pagination meta={{ ...photos.data.meta, per_page: 24 }} page={page} noun={['photo', 'photos']} onPage={setPage} />}
      </DialogContent>
    </Dialog>
  )
}

/** The photos on the picture, with which part of each is shown. */
export function PhotoChoice({ content, max, chosen, onChange }: { content: ContentDetail; max: number; chosen: Chosen[]; onChange: (photos: Chosen[]) => void }) {
  const [known, setKnown] = useState(content.photos)
  const [choosing, setChoosing] = useState(false)
  const used = chosen.slice(0, max)
  const photoOf = (id: string) => known.find((photo) => photo.id === id) ?? content.photos.find((photo) => photo.id === id)
  return (
    <div className="grid gap-4">
      {used.map((photo, i) => {
        const info = photoOf(photo.id)
        return (
          <div key={photo.id} role="group" aria-label={`Photo ${i + 1}`} className="grid gap-3 rounded-lg border border-border p-3 text-sm sm:grid-cols-[8rem_1fr]">
            {info ? <FadeImage src={info.url} alt="" className="aspect-[4/3] w-full rounded bg-muted object-cover" /> : <p className="text-destructive">This photo is not public any more. Remove it.</p>}
            <div className="grid min-w-0 gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-medium">{info?.business ?? `Photo ${i + 1}`}</span>
                <Button size="sm" variant="outline" className="h-11 md:h-8" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(used.filter((other) => other !== photo))}>Remove</Button>
              </div>
              {info && SLIDERS.map(([key, label, min, top, step]) => (
                <label key={key} className="grid min-h-11 grid-cols-[6.5rem_1fr] items-center gap-2 md:min-h-8">
                  <span className="text-muted-foreground">{label}</span>
                  <input type="range" min={min} max={top} step={step} value={photo[key]} onChange={(event) => onChange(used.map((other) => (other === photo ? { ...photo, [key]: Number(event.target.value) } : other)))} className="w-full accent-brand" />
                </label>
              ))}
            </div>
          </div>
        )
      })}
      {used.length < max
        ? <Button variant="outline" className="h-11 justify-self-start" onClick={() => setChoosing(true)}>Add a photo</Button>
        : <p className="text-sm text-muted-foreground">This template has room for {max} {max === 1 ? 'photo' : 'photos'}. Remove one to choose another.</p>}
      {choosing && (
        <PhotoDialog content={content} taken={used.map(({ id }) => id)} onClose={() => setChoosing(false)}
          onChoose={(photo) => { setKnown((all) => [...all, photo]); onChange([...used, { id: photo.id, x: 0.5, y: 0.38, zoom: 1 }]); setChoosing(false) }} />
      )}
    </div>
  )
}

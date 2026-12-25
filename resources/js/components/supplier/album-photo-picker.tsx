import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, PlayIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { albumsKey, itemName, portfolioKey, updatePortfolioItem, type PortfolioAlbum, type PortfolioItem } from '@/lib/supplier/portfolio-api'

/**
 * Choose the album's photos inside the album dialog (UX audit 2026-12-24): tap a photo to add it or take it out.
 * Each tap saves at once through the photo's own `album` field, the same change as the Album menu under
 * "Your photos". A photo in another album says so and moves here when tapped.
 */
export function AlbumPhotoPicker({ businessId, album, albums, items }: { businessId: string; album: PortfolioAlbum; albums: PortfolioAlbum[]; items: PortfolioItem[] }) {
  const queryClient = useQueryClient()
  const move = useMutation({
    mutationFn: ({ item, into }: { item: PortfolioItem; into: string | null }) => updatePortfolioItem(businessId, item.id, { album: into }),
    onSettled: () => Promise.all([portfolioKey(businessId), albumsKey(businessId)].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
  const inside = items.filter((item) => item.album === album.id).length
  const titleOf = (id: string | null) => albums.find((entry) => entry.id === id)?.title

  return (
    <div className="grid gap-1.5">
      <span id="album-photos-label" className="text-sm font-medium">Photos in this album ({inside})</span>
      <p className="text-xs text-muted-foreground">Tap a photo to add it or take it out. Changes save right away.</p>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos yet. Upload them in “Add portfolio photos” first.</p>
      ) : (
        <div role="group" aria-labelledby="album-photos-label" className="grid max-h-72 auto-rows-max grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
          {items.map((item, index) => {
            const on = item.album === album.id
            const elsewhere = !on ? titleOf(item.album) : undefined
            const name = itemName(item, index)
            const thumb = item.image.thumb?.url ?? item.image.card?.url
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                aria-label={elsewhere ? `${name}, in ${elsewhere}` : name}
                // Not `disabled`: that would drop the keyboard focus on every tap.
                aria-disabled={move.isPending}
                onClick={() => { if (!move.isPending) move.mutate({ item, into: on ? null : album.id }) }}
                className={`relative aspect-square overflow-hidden rounded border-2 bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-primary ${on ? 'border-primary' : 'border-transparent hover:border-border'}`}
              >
                {item.type === 'video_link' || !thumb
                  ? <span className="flex size-full items-center justify-center bg-foreground text-white"><PlayIcon aria-hidden="true" className="size-6" /></span>
                  : <img src={thumb} alt="" loading="lazy" decoding="async" className={`size-full object-cover ${on ? '' : 'opacity-80'}`} />}
                {on && <span aria-hidden="true" className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-primary text-white"><CheckIcon className="size-3.5" /></span>}
                {elsewhere && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 py-0.5 text-[10px] text-white">{elsewhere}</span>}
              </button>
            )
          })}
        </div>
      )}
      {move.isError && <FormAlert error={withFieldMessage(move.error)} />}
    </div>
  )
}

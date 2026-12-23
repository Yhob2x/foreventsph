import { AlbumIcon, PlayIcon } from 'dafyn'
import { useState, type CSSProperties } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import { Button } from '@/components/ui/button'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import type { PublicSupplier } from '@/lib/public/discovery'
import { cn } from '@/lib/utils'

type Item = PublicSupplier['portfolio'][number]
type Album = PublicSupplier['albums'][number]
/** Which photo to open: an album's items, or the loose items (album null). */
export type OpenWork = (album: string | null, index: number) => void

/** A long portfolio must not push the services and contact out of reach. */
const FIRST_ITEMS = 12

const monthLabel = (month: string | null) => month ? new Date(`${month}-01T00:00:00`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : null
const zoom = 'group-hover:scale-[1.02] group-focus-visible:scale-[1.02]'

/**
 * One tile of the justified gallery: tiles in a row share a height and fill the width, each at its own
 * proportions, so nothing is cropped and the reading order is left to right. From `sm`, the width limit
 * keeps a photo that is alone in its row at most 42rem tall (30rem when upright).
 */
function tileStyle(item: Item): CSSProperties {
  const ratio = item.video ? 16 / 9 : item.width && item.height ? item.width / item.height : 4 / 3
  // Grow is scaled up because a row whose grow values add up to less than 1 would not fill the width.
  return { flexGrow: ratio * 100, flexBasis: `calc(var(--row) * ${ratio})`, maxWidth: `min(100%, calc(var(${ratio < 1 ? '--tallest-upright' : '--tallest'}) * ${ratio}))`, aspectRatio: ratio }
}

function AlbumCover({ album, items }: { album: Album; items: Item[] }) {
  // A before/after album shows its first pair, so the change is visible before opening it.
  const pair = album.layout === 'pairs' ? items.slice(0, 2).filter((item) => item.image_url) : []
  if (pair.length === 2) {
    return (
      <span className="grid h-full grid-cols-2 gap-0.5">
        {pair.map((item, i) => (
          <span key={item.id} className="relative overflow-hidden">
            <FadeImage src={item.image_url ?? undefined} srcSet={item.srcset ?? undefined} sizes={IMAGE_SIZES.work} alt="" loading="lazy" decoding="async" className={`size-full object-cover ${zoom}`} />
            <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-semibold text-white">{i === 0 ? 'Before' : 'After'}</span>
          </span>
        ))}
      </span>
    )
  }
  if (!album.cover) return <span className="flex h-full items-center justify-center text-muted-foreground"><AlbumIcon aria-hidden="true" className="size-8" /></span>
  return <FadeImage src={album.cover.url} srcSet={album.cover.srcset ?? undefined} sizes={IMAGE_SIZES.work} alt="" loading="lazy" decoding="async" className={`size-full object-cover ${zoom}`} />
}

export function WorkSection({ supplier, loose, linkedPhoto, onOpen }: {
  supplier: PublicSupplier
  /** Items outside every album. */ loose: Item[]
  /** Photo id from a #photo-… link; always shown. */ linkedPhoto: string | null
  onOpen: OpenWork
}) {
  const [showAll, setShowAll] = useState(false)
  const { albums, name } = supplier
  const all = showAll || loose.slice(FIRST_ITEMS).some((item) => item.id === linkedPhoto)
  const shown = all ? loose : loose.slice(0, FIRST_ITEMS)
  return (
    <>
      {albums.length > 0 && (
        <ul aria-label="Albums" className="grid gap-x-5 gap-y-8 sm:grid-cols-2">
          {albums.map((album) => (
            <li key={album.id} className="group/album only:sm:col-span-2">
              <button id={`album-${album.id}`} type="button" onClick={() => onOpen(album.id, 0)} className="group block w-full scroll-mt-36 text-left">
                <span className="block aspect-[4/3] overflow-hidden rounded bg-muted group-only/album:sm:aspect-video">
                  <AlbumCover album={album} items={album.items.flatMap((id) => supplier.portfolio.find((item) => item.id === id) ?? [])} />
                </span>
                <span className="mt-3 block text-lg font-semibold break-words">{album.title}</span>
                <span className="block text-sm text-muted-foreground">
                  {[album.event_type?.name, album.location, monthLabel(album.event_month), album.layout === 'pairs' ? 'Before & after' : null, `${album.count} ${album.count === 1 ? 'item' : 'items'}`].filter(Boolean).join(' · ')}
                </span>
                {album.description && <span className="mt-1.5 line-clamp-2 text-sm">{album.description}</span>}
                {album.tags.length > 0 && (
                  <span className="mt-2 flex flex-wrap gap-1.5" aria-label="Tags">
                    {album.tags.map((tag) => <span key={tag} className="rounded-full border border-border px-2.5 py-0.5 text-xs">{tag}</span>)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {albums.length > 0 && loose.length > 0 && <h3 className="mt-10 mb-4 text-lg font-semibold">More work</h3>}
      {loose.length > 0 && (
        <div className="flex flex-wrap items-start gap-2 [--row:10rem] [--tallest-upright:100rem] [--tallest:100rem] sm:gap-3 sm:[--row:17rem] sm:[--tallest-upright:30rem] sm:[--tallest:42rem]">
          {shown.map((item, index) => (
            <button
              key={item.id ?? item.image_url}
              id={item.id ? `photo-${item.id}` : undefined}
              type="button"
              style={tileStyle(item)}
              onClick={() => onOpen(null, index)}
              aria-label={item.video ? `Play video: ${item.caption ?? name}` : undefined}
              className={cn('group relative block scroll-mt-36 overflow-hidden rounded', item.video ? 'bg-foreground text-white' : 'bg-muted')}
            >
              {item.video ? (
                // Branded placeholder: third-party thumbnails are never hotlinked (UI_UX §19).
                <span className="flex h-full flex-col items-center justify-center gap-2 p-4">
                  <PlayIcon aria-hidden="true" className="size-10" />
                  {item.caption && <span className="line-clamp-2 text-center text-sm font-semibold">{item.caption}</span>}
                </span>
              ) : (
                <>
                  <FadeImage src={item.image_url ?? undefined} srcSet={item.srcset ?? undefined} sizes={IMAGE_SIZES.work} alt={item.alt_text ?? item.caption ?? name} loading="lazy" decoding="async" className={`size-full object-cover ${zoom}`} />
                  {/* Hover details (Behance pattern); the viewer shows the same caption, so nothing is hover-only. */}
                  <span data-hover-details aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-4 pt-12 text-left text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                    {item.caption && <span className="block truncate font-semibold">{item.caption}</span>}
                    <span className="block truncate text-sm text-white/85">{name}</span>
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
      )}
      {shown.length < loose.length && (
        <Button type="button" variant="outline" size="lg" className="mt-6 w-full sm:w-auto" onClick={() => setShowAll(true)}>Show all {loose.length} photos and videos</Button>
      )}
    </>
  )
}

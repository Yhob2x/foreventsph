import { AlbumIcon, PlayIcon, ShareIcon } from 'dafyn'
import { useState } from 'react'
import { OpenAlbum } from '@/components/public/album-gallery'
import { FadeImage } from '@/components/public/fade-image'
import type { ViewerPhoto } from '@/components/public/photo-viewer'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import type { Business } from '@/lib/supplier/api'
import { isPublicPhoto, type PortfolioAlbum, type PortfolioItem } from '@/lib/supplier/portfolio-api'

const grid = 'grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3'
const tile = 'group relative aspect-[4/3] overflow-hidden rounded bg-muted'
const picture = 'h-full w-full object-cover group-hover:scale-[1.02]'
const srcSet = ({ image }: PortfolioItem) => [image.thumb, image.card, image.large].flatMap((size) => (size?.url ? [`${size.url} ${size.width}w`] : [])).join(', ') || undefined

/** The owner's Work tab, arranged as customers see it: albums as one picture each, then the other work (owner 2026-12-30). */
export function OwnWork({ business, items, albums, onShare }: { business: Business; items: PortfolioItem[]; albums: PortfolioAlbum[]; onShare: (photo: string) => void }) {
  const [opened, setOpened] = useState<string | null>(null)
  const ready = (item: PortfolioItem) => item.moderation_status !== 'removed' && (item.type === 'video_link' || !!(item.image.card ?? item.image.thumb)?.url)
  const published = business.status === 'published'
  const groups = albums.map((album) => ({ album, all: items.filter((item) => item.album === album.id) })).filter(({ all }) => all.length > 0)
  const loose = items.filter((item) => !groups.some(({ album }) => album.id === item.album))
  const openable = groups.filter(({ all }) => all.some(ready))
  const open = groups.find(({ album }) => album.id === opened)
  // Without an id: the viewer then leaves out Appreciate and Report, which are for visitors.
  const toViewer = (item: PortfolioItem): ViewerPhoto => {
    const image = item.image.large ?? item.image.card ?? item.image.thumb
    return {
      url: image?.url ?? '', srcset: srcSet(item), width: image?.width, height: image?.height, video: item.video,
      alt: item.alt_text ?? item.caption ?? business.name, caption: item.caption, supplier: { slug: business.slug, name: business.name, category: null },
    }
  }

  return (
    <>
      {groups.length > 0 && (
        <ul aria-label="Albums" className={`mb-8 ${grid}`}>
          {groups.map(({ album, all }) => {
            const cover = (all.find((item) => item.id === album.cover && item.image.card) ?? all.find((item) => item.image.card))?.image.card?.url
            return (
              <li key={album.id}>
                <button type="button" disabled={!all.some(ready)} onClick={() => setOpened(album.id)} className="block w-full text-left">
                  <span className={`${tile} block`}>
                    {cover ? <FadeImage key={cover} src={cover} alt="" loading="lazy" decoding="async" className={picture} />
                      : <span className="flex h-full items-center justify-center text-muted-foreground"><AlbumIcon aria-hidden="true" className="size-8" /></span>}
                  </span>
                  <span className="mt-2 block truncate font-semibold">{album.title}</span>
                  <span className="block text-sm text-muted-foreground">{all.length} {all.length === 1 ? 'item' : 'items'}{album.visibility === 'hidden' && ' · Hidden'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {groups.length > 0 && loose.length > 0 && <h3 className="mb-3 text-lg font-semibold">More work</h3>}
      {loose.length > 0 && (
        <ul aria-label="Work" className={grid}>
          {loose.map((item) => {
            const image = item.image.card ?? item.image.thumb
            return (
              <li key={item.id} className={tile}>
                {image ? (
                  <>
                    <FadeImage key={image.url} src={image.url} srcSet={srcSet(item)} sizes={IMAGE_SIZES.profile} width={image.width} height={image.height} alt={item.alt_text ?? item.caption ?? ''} loading="lazy" decoding="async" className={picture} />
                    {published && isPublicPhoto(item) && (
                      <button type="button" aria-label={`Share ${item.caption || 'this work'}`} onClick={() => onShare(item.id)} className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                        <ShareIcon aria-hidden="true" className="size-5" />
                      </button>
                    )}
                  </>
                ) : item.type === 'video_link' && item.moderation_status !== 'removed' ? (
                  <p className="flex h-full flex-col items-center justify-center gap-2 bg-foreground px-3 text-center text-sm text-white">
                    <PlayIcon aria-hidden="true" className="size-8" />
                    <span className="line-clamp-2">{item.caption || <><span className="capitalize">{item.video?.provider}</span> video</>}</span>
                  </p>
                ) : (
                  <p className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    {item.moderation_status === 'removed' ? 'Removed by foreventsPh' : item.processing_status === 'failed' ? 'Could not process' : 'Processing…'}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {open && (
        <OpenAlbum title={open.album.title} photos={open.all.filter(ready).map(toViewer)} pairs={open.album.layout === 'pairs'} pageOnly={!published} onStep={openable.length > 1 ? (delta) => setOpened(openable[(openable.indexOf(open) + delta + openable.length) % openable.length].album.id) : undefined} onClose={() => setOpened(null)} />
      )}
    </>
  )
}

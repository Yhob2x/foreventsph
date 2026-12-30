import { PlayIcon } from 'dafyn'
import { FadeImage } from '@/components/public/fade-image'
import type { ViewerPhoto } from '@/components/public/photo-viewer'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'

/** All photos of an album on one white sheet: masonry, each photo whole (owner 2026-12-30). */
export function AlbumGrid({ photos, name, onOpen }: { photos: ViewerPhoto[]; name: string; onOpen?: (index: number) => void }) {
  // Up to three photos fill the width instead of leaving columns empty.
  const columns = photos.length === 1 ? '' : photos.length === 2 ? 'columns-2' : photos.length === 3 ? 'columns-2 md:columns-3' : 'columns-2 md:columns-3 lg:columns-4'
  return (
    <div className={`${columns} gap-1 bg-background p-1 pb-0`}>
      {photos.map((photo, index) => (
        <button
          key={photo.id ?? photo.video?.embed_url ?? photo.url}
          type="button"
          aria-label={photo.video ? `Play video: ${photo.caption ?? name}` : undefined}
          disabled={!onOpen}
          onClick={() => onOpen?.(index)}
          className="mb-1 block w-full break-inside-avoid overflow-hidden bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"
        >
          {photo.video ? (
            <span className="flex aspect-video items-center justify-center bg-foreground text-white"><PlayIcon aria-hidden="true" className="size-10" /></span>
          ) : (
            <FadeImage
              src={photo.url}
              srcSet={photo.srcset ?? undefined}
              sizes={IMAGE_SIZES.album}
              alt={photo.alt}
              width={photo.width ?? undefined}
              height={photo.height ?? undefined}
              loading="lazy"
              decoding="async"
              className="block h-auto w-full"
            />
          )}
        </button>
      ))}
    </div>
  )
}

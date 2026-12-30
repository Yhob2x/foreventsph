import { CloseIcon, PlayIcon } from 'dafyn'
import { useEffect, useState } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import { PhotoViewer } from '@/components/public/on-demand'
import type { ViewerPhoto } from '@/components/public/photo-viewer'
import { useBackToClose } from '@/hooks/use-back-to-close'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'

/** An open album: the window with its photos, or the viewer at once for a single photo and for before-and-after pairs. */
export function OpenAlbum({ title, name, photos, pairs, pageOnly = false, onClose }: {
  title: string; name: string; photos: ViewerPhoto[]; pairs: boolean; onClose: () => void
  /** For a business that is not online: the viewer's links and buttons need its public profile. */ pageOnly?: boolean
}) {
  const [page] = useState(pageOnly || (!pairs && photos.length > 1))
  const [index, setIndex] = useState(page ? null : 0)
  return (
    <>
      {page && <AlbumGallery title={title} name={name} photos={photos} covered={index !== null} onOpen={pageOnly ? undefined : setIndex} onClose={onClose} />}
      {index !== null && photos[index] && (
        <PhotoViewer photos={photos} index={index} onIndex={setIndex} onClose={() => (page ? setIndex(null) : onClose())} title={title} pairs={pairs} />
      )}
    </>
  )
}

/**
 * All photos of one album in a window over the profile, which scrolls inside (owner 2026-12-30): masonry, each photo whole.
 * A photo opens in the PhotoViewer above it; `covered` is true meanwhile.
 */
function AlbumGallery({ title, name, photos, covered, onOpen, onClose }: {
  title: string; name: string; photos: ViewerPhoto[]; covered: boolean; onOpen?: (index: number) => void; onClose: () => void
}) {
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  // Set again when the viewer above closes, because the viewer lets the page scroll.
  useEffect(() => {
    if (!covered) document.body.style.overflow = 'hidden'
  }, [covered])
  useEffect(() => () => {
    document.body.style.overflow = ''
  }, [])
  const close = useBackToClose(() => {
    onClose()
    opener?.focus()
  })
  // Keep Tab inside: wrap from the last photo to Close and back.
  const trapTab = (event: React.KeyboardEvent<HTMLElement>) => {
    const buttons = event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled])')
    const [from, to] = event.shiftKey ? [buttons[0], buttons[buttons.length - 1]] : [buttons[buttons.length - 1], buttons[0]]
    if (document.activeElement !== from) return
    event.preventDefault()
    to.focus()
  }
  // Two or three photos fill the width instead of leaving columns empty.
  const columns = photos.length === 2 ? 'columns-2' : photos.length === 3 ? 'columns-2 md:columns-3' : 'columns-2 md:columns-3 lg:columns-4'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 backdrop-blur-md animate-in fade-in-0 duration-150 sm:p-8"
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`All photos in ${title}`}
        tabIndex={-1} // a press between the photos keeps focus here, so Escape still works
        className="max-h-full w-full max-w-5xl overflow-y-auto overscroll-contain rounded-xl bg-background shadow-xl outline-none"
        onKeyDown={(event) => {
          if (event.key === 'Tab') trapTab(event)
          if (event.key === 'Escape') close()
        }}
      >
        <header className="sticky top-0 z-10 flex items-center gap-3 bg-background px-4 py-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold">{title}</h2>
            <p className="truncate text-sm text-muted-foreground">{name} · {photos.length} {photos.length === 1 ? 'item' : 'items'}</p>
          </div>
          <button type="button" autoFocus aria-label="Close" onClick={close} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
            <CloseIcon aria-hidden="true" />
          </button>
        </header>
        <div className={`${columns} gap-1 px-2 pb-1 sm:px-4 sm:pb-3`}>
          {photos.map((photo, index) => (
            <button
              key={photo.id ?? photo.video?.embed_url ?? photo.url}
              type="button"
              aria-label={photo.video ? `Play video: ${photo.caption ?? name}` : undefined}
              disabled={!onOpen}
              onClick={() => onOpen?.(index)}
              className="mb-1 block w-full scroll-mt-20 break-inside-avoid overflow-hidden bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"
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
      </div>
    </div>
  )
}

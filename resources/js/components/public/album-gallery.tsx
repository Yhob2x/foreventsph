import { CloseIcon, PlayIcon } from 'dafyn'
import { useEffect, useState } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import type { ViewerPhoto } from '@/components/public/photo-viewer'
import { useBackToClose } from '@/hooks/use-back-to-close'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'

/**
 * All photos of one album on a page of its own that scrolls down (owner 2026-12-30): masonry, each photo whole.
 * A photo opens in the PhotoViewer above it; `covered` is true meanwhile.
 */
export function AlbumGallery({ title, name, photos, covered, onOpen, onClose }: {
  title: string; name: string; photos: ViewerPhoto[]; covered: boolean; onOpen: (index: number) => void; onClose: () => void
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
    const buttons = event.currentTarget.querySelectorAll('button')
    const [from, to] = event.shiftKey ? [buttons[0], buttons[buttons.length - 1]] : [buttons[buttons.length - 1], buttons[0]]
    if (document.activeElement !== from) return
    event.preventDefault()
    to.focus()
  }
  // Two or three photos fill the width instead of leaving columns empty.
  const columns = photos.length === 2 ? 'columns-2' : photos.length === 3 ? 'columns-2 md:columns-3' : 'columns-2 md:columns-3 lg:columns-4'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`All photos in ${title}`}
      className="fixed inset-0 z-50 overflow-y-auto bg-background animate-in fade-in-0 duration-150"
      onKeyDown={(event) => {
        if (event.key === 'Tab') trapTab(event)
        if (event.key === 'Escape') close()
      }}
    >
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-background px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{title}</h2>
          <p className="truncate text-sm text-muted-foreground">{name} · {photos.length} items</p>
        </div>
        <button type="button" autoFocus aria-label="Close" onClick={close} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
          <CloseIcon aria-hidden="true" />
        </button>
      </header>
      <div className={`${columns} gap-1 px-1 pb-6 sm:gap-2 sm:px-6`}>
        {photos.map((photo, index) => (
          <button
            key={photo.id ?? photo.url}
            type="button"
            aria-label={photo.video ? `Play video: ${photo.caption ?? name}` : undefined}
            onClick={() => onOpen(index)}
            className="mb-1 block w-full scroll-mt-20 break-inside-avoid overflow-hidden bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring sm:mb-2"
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
  )
}

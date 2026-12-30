import { useState } from 'react'
import { PhotoViewer } from '@/components/public/on-demand'
import type { ViewerPhoto } from '@/components/public/photo-viewer'

/**
 * An open album: all its photos in one window, and a pressed photo in the viewer above it. A single photo and
 * before-and-after pairs open in the viewer at once.
 */
export function OpenAlbum({ title, photos, pairs, pageOnly = false, onStep, onClose }: {
  title: string; photos: ViewerPhoto[]; pairs: boolean; onClose: () => void
  /** To the next (1) or previous (-1) album; left out when there is no other. */ onStep?: (delta: number) => void
  /** For a business that is not online: the viewer's links and buttons need its public profile. */ pageOnly?: boolean
}) {
  // Decided once: the window stays while it steps to an album of another kind, and keeps its one Back entry.
  const [page] = useState(pageOnly || (!pairs && photos.length > 1))
  const [index, setIndex] = useState(page ? null : 0)
  return (
    <>
      {page && (
        <PhotoViewer
          photos={photos}
          index={0}
          title={title}
          album={{ covered: index !== null, onOpen: pageOnly ? undefined : (at) => setIndex(pairs ? at - (at % 2) : at), onStep, plain: pageOnly }}
          onIndex={setIndex}
          onClose={onClose}
        />
      )}
      {index !== null && photos[index] && (
        <PhotoViewer photos={photos} index={index} onIndex={setIndex} onClose={() => (page ? setIndex(null) : onClose())} title={title} pairs={pairs} inAlbum={page} />
      )}
    </>
  )
}

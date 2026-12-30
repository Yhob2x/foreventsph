import { router } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { OpenAlbum } from '@/components/public/album-gallery'
import { Opening } from '@/components/public/opening'
import { discoveryKeys, getSupplier, type PublicSupplier } from '@/lib/public/discovery'
import type { FeedItem } from '@/lib/public/feed'
import { albumPhotos } from '@/lib/public/viewer-photos'

/** An album pressed in the feed: opens over the feed with the photos of the supplier's profile. */
export function FeedAlbum({ item, albumId, onStep, onClose }: { item: FeedItem; albumId: string; onStep?: (delta: number) => void; onClose: () => void }) {
  const { slug } = item.supplier
  const query = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug), placeholderData: keepPreviousData })
  const album = query.data?.albums.find((entry) => entry.id === albumId)
  // The album before stays on screen while the next one loads.
  const [shown, setShown] = useState<{ supplier: PublicSupplier; albumId: string } | null>(null)
  if (album && query.data && (shown?.supplier !== query.data || shown.albumId !== albumId)) setShown({ supplier: query.data, albumId })
  const current = shown?.supplier.albums.find((entry) => entry.id === shown.albumId)
  // Not to be had here (offline, or changed since the feed loaded): the profile page says what is there now.
  const gone = !album && !query.isFetching
  useEffect(() => {
    if (gone) router.visit(`/suppliers/${slug}#photo-${item.id}`)
  }, [gone, slug, item.id])
  if (!shown || !current) return <Opening />
  return (
    <>
      <OpenAlbum title={current.title} photos={albumPhotos(shown.supplier, current)} pairs={current.layout === 'pairs'} onStep={onStep} onClose={onClose} />
      {!album && <Opening />}
    </>
  )
}

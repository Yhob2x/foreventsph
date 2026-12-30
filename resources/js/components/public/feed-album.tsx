import { router } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { OpenAlbum } from '@/components/public/album-gallery'
import { Opening } from '@/components/public/opening'
import { discoveryKeys, getSupplier } from '@/lib/public/discovery'
import type { FeedItem } from '@/lib/public/feed'
import { albumPhotos } from '@/lib/public/viewer-photos'

/** An album pressed in the feed: opens over the feed with the photos of the supplier's profile. */
export function FeedAlbum({ item, albumId, onClose }: { item: FeedItem; albumId: string; onClose: () => void }) {
  const { slug } = item.supplier
  const query = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug) })
  const album = query.data?.albums.find((entry) => entry.id === albumId)
  // Not to be had here (offline, or changed since the feed loaded): the profile page says what is there now.
  const gone = !album && !query.isFetching
  useEffect(() => {
    if (gone) router.visit(`/suppliers/${slug}#photo-${item.id}`)
  }, [gone, slug, item.id])
  if (!query.data || !album) return <Opening />
  return <OpenAlbum title={album.title} name={query.data.name} photos={albumPhotos(query.data, album)} pairs={album.layout === 'pairs'} onClose={onClose} />
}

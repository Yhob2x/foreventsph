import type { ViewerPhoto } from '@/components/public/photo-viewer'
import type { PublicSupplier } from '@/lib/public/discovery'

/** A work of a public profile as the photo viewer shows it. */
export const toViewer = (supplier: PublicSupplier, item: PublicSupplier['portfolio'][number]): ViewerPhoto => ({
  id: item.id,
  url: item.image_url ?? '',
  video: item.video,
  srcset: item.srcset,
  width: item.width,
  height: item.height,
  alt: item.alt_text ?? item.caption ?? supplier.name,
  caption: item.caption ?? null,
  appreciations: item.appreciations,
  appreciated: item.appreciated,
  album: item.album?.id,
  supplier: { slug: supplier.slug, name: supplier.name, category: supplier.categories[0]?.slug ?? null },
})

export const albumPhotos = (supplier: PublicSupplier, album: PublicSupplier['albums'][number]): ViewerPhoto[] =>
  album.items.map((id) => supplier.portfolio.find((item) => item.id === id)).filter((item) => item !== undefined).map((item) => toViewer(supplier, item))

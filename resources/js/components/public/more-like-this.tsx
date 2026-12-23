import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { FadeImage } from '@/components/public/fade-image'
import { ThumbRowSkeleton } from '@/components/public/skeletons'
import { Button } from '@/components/ui/button'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { feedItems, getFeed } from '@/lib/public/feed'

/**
 * "More Like This" in the profile photo viewer (WP-2.2): photos from other suppliers in the
 * same category. Organic order only, same as the Home feed.
 */
export function MoreLikeThis({ category, excludeSlug }: { category: string; excludeSlug: string }) {
  const query = useInfiniteQuery({
    queryKey: ['more-like-this', category, excludeSlug],
    queryFn: ({ pageParam }) => getFeed(category, pageParam, { perPage: 12, excludeSupplier: excludeSlug }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
  })
  const items = feedItems(query.data?.pages)

  if (query.isPending) return <ThumbRowSkeleton />
  if (query.isError && !query.data) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="text-sm text-white/80">Similar work could not be loaded.</p>
        <Button variant="outline" className="h-11 text-foreground" onClick={() => void query.refetch()}>Try again</Button>
      </div>
    )
  }
  if (items.length === 0) return <p className="text-sm text-white/80">No similar work yet.</p>

  return (
    <div className="flex items-center gap-3 overflow-x-auto pb-2">
      {items.map((item) => (
        <Link
          key={item.id}
          href={`/suppliers/${item.supplier.slug}#photo-${item.id}`}
          replace // takes over the viewer's own history entry
          className="block shrink-0 overflow-hidden rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <FadeImage
            src={item.image.url}
            srcSet={item.image.srcset ?? undefined}
            sizes={IMAGE_SIZES.thumb}
            alt={`${item.alt_text ?? item.caption ?? 'Portfolio photo'} by ${item.supplier.name}`}
            width={item.image.width ?? undefined}
            height={item.image.height ?? undefined}
            loading="lazy"
            decoding="async"
            className="h-24 w-auto object-cover sm:h-28"
          />
        </Link>
      ))}
      {query.hasNextPage && (
        <Button variant="outline" className="h-11 shrink-0" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchNextPageError ? 'Try again' : 'Load more'}
        </Button>
      )}
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { getFeed } from '@/lib/public/feed'
import { cn } from '@/lib/utils'

/**
 * Category chip with a real portfolio photo behind its name (WP-2.2c, Behance pattern).
 * Shares the onboarding topic-tile query, so the photo is usually cached already.
 */
export function CategoryChip({ category, to, active }: { category: { slug: string; name: string; published_supplier_count: number }; to: string; active: boolean }) {
  const preview = useQuery({
    queryKey: ['topic-preview', category.slug],
    queryFn: () => getFeed(category.slug, null, { perPage: 3 }),
    enabled: category.published_supplier_count > 0,
    staleTime: 300_000,
  })
  const photo = preview.data?.data[0]
  return (
    <Link
      href={to}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'relative inline-flex min-h-11 shrink-0 items-center overflow-hidden rounded-md px-5 text-sm font-bold whitespace-nowrap',
        photo ? 'text-white' : 'border border-border bg-white hover:border-foreground',
        active && 'ring-2 ring-foreground ring-offset-2',
      )}
    >
      {photo && (
        <>
          <img src={photo.image.url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
          {/* Dark overlay keeps white text above 4.5:1 on any photo. */}
          <span aria-hidden="true" className="absolute inset-0 bg-black/60" />
        </>
      )}
      <span className="relative">{category.name}</span>
    </Link>
  )
}

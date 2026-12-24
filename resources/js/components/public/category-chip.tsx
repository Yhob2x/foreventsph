import { Link } from '@inertiajs/react'
import { FadeImage } from '@/components/public/fade-image'
import type { PublicCategory } from '@/lib/taxonomy/public'
import { cn } from '@/lib/utils'

/** Category chip with a real portfolio photo behind its name (WP-2.2c, Behance pattern). */
export function CategoryChip({ category, to, active }: { category: PublicCategory; to: string; active: boolean }) {
  const photo = category.thumbnail_url
  return (
    <Link
      href={to}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'group relative inline-flex min-h-11 shrink-0 items-center overflow-hidden rounded-md px-5 text-sm font-bold whitespace-nowrap',
        photo ? 'text-white' : 'border border-border bg-white transition-colors duration-150 hover:border-foreground',
        active && 'ring-2 ring-foreground ring-offset-2',
      )}
    >
      {photo && (
        <>
          <FadeImage src={photo} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover group-hover:scale-[1.04] [&_svg]:hidden" />
          {/* Dark overlay keeps white text above 4.5:1 on any photo. */}
          <span aria-hidden="true" className="absolute inset-0 bg-black/60" />
        </>
      )}
      <span className="relative">{category.name}</span>
    </Link>
  )
}

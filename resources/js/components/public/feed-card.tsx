import { EyeIcon, ThumbsUpIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { Link } from '@inertiajs/react'
import { compactCount } from '@/lib/format/count'
import type { FeedItem } from '@/lib/public/feed'

/**
 * FeedCard (UI_UX_GUIDELINES §9): photo at its natural ratio, then supplier name and main
 * category. The caption shows on hover but nothing is hover-only.
 * A plain click opens the photo viewer in place (WP-2.2); the link still works for new tabs.
 * `grid` (Home, WP-2.2c; WP-2.3): a 4:3 crop, then the supplier's logo and name and the photo's
 * real appreciation and view counts (each hidden at 0; display only, never ranking).
 */
export function FeedCard({ item, onOpen, variant = 'masonry' }: { item: FeedItem; onOpen?: () => void; variant?: 'masonry' | 'grid' }) {
  const grid = variant === 'grid'
  const profile = `/suppliers/${item.supplier.slug}`
  const photo = `${profile}#photo-${item.id}`
  return (
    <article>
      <Link
        href={photo}
        className="group relative block overflow-hidden rounded bg-muted"
        onClick={(e) => {
          if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
          e.preventDefault()
          onOpen()
        }}
      >
        <img
          src={item.image.url}
          alt={item.alt_text ?? item.caption ?? `Work by ${item.supplier.name}`}
          width={item.image.width ?? undefined}
          height={item.image.height ?? undefined}
          loading="lazy"
          decoding="async"
          className={grid ? 'aspect-[4/3] w-full object-cover' : 'h-auto w-full'}
        />
        {item.caption && (
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-10 text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            {item.caption}
          </span>
        )}
      </Link>
      {grid ? (
        <div className="mt-2 flex items-center gap-2">
          <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-xs font-bold text-white">
            {item.supplier.logo_url ? <img src={item.supplier.logo_url} alt="" className="size-full object-cover" /> : item.supplier.name.charAt(0).toUpperCase()}
          </span>
          <Link href={profile} className="min-w-0 truncate text-sm font-bold hover:underline">{item.supplier.name}</Link>
          <span className="ml-auto flex shrink-0 items-center gap-3 text-xs font-semibold text-muted-foreground">
            <Count n={item.appreciations} label="appreciations" icon={<ThumbsUpIcon aria-hidden="true" className="size-4" />} />
            <Count n={item.views} label="views" icon={<EyeIcon aria-hidden="true" className="size-4" />} />
          </span>
        </div>
      ) : (
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <Link href={profile} className="truncate font-bold hover:underline">{item.supplier.name}</Link>
          {item.supplier.category && <span className="shrink-0 text-sm text-muted-foreground">{item.supplier.category.name}</span>}
        </div>
      )}
    </article>
  )
}

function Count({ n, label, icon }: { n: number; label: string; icon: ReactNode }) {
  if (n <= 0) return null
  return <span role="img" aria-label={`${n.toLocaleString('en')} ${label}`} className="flex items-center gap-1">{icon}{compactCount(n)}</span>
}

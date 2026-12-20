import { Link } from 'react-router'
import type { FeedItem } from '@/lib/public/feed'

/**
 * FeedCard (UI_UX_GUIDELINES §9): photo at its natural ratio, then supplier name and main
 * category. The caption shows on hover but nothing is hover-only. No counts of any kind.
 * A plain click opens the photo viewer in place (WP-2.2); the link still works for new tabs.
 * `grid` (Home, WP-2.2c): a 4:3 crop, then the supplier's initial and name.
 */
export function FeedCard({ item, onOpen, variant = 'masonry' }: { item: FeedItem; onOpen?: () => void; variant?: 'masonry' | 'grid' }) {
  const grid = variant === 'grid'
  const profile = `/suppliers/${item.supplier.slug}`
  const photo = `${profile}#photo-${item.id}`
  return (
    <article>
      <Link
        to={photo}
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
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-10 text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
            {item.caption}
          </span>
        )}
      </Link>
      {grid ? (
        <div className="mt-2 flex items-center gap-2">
          <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-white">
            {item.supplier.name.charAt(0).toUpperCase()}
          </span>
          <Link to={profile} className="truncate text-sm font-bold hover:underline">{item.supplier.name}</Link>
        </div>
      ) : (
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <Link to={profile} className="truncate font-bold hover:underline">{item.supplier.name}</Link>
          {item.supplier.category && <span className="shrink-0 text-sm text-muted-foreground">{item.supplier.category.name}</span>}
        </div>
      )}
    </article>
  )
}

import { EyeIcon, ImagesIcon, ThumbsUpIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { Link } from '@inertiajs/react'
import { CollaboratorsPopover } from '@/components/public/collaborators-popover'
import { FadeImage } from '@/components/public/fade-image'
import { compactCount } from '@/lib/format/count'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { cardAlbum, type FeedItem } from '@/lib/public/feed'
import { cn } from '@/lib/utils'

/**
 * FeedCard (UI_UX_GUIDELINES §9; Home grid, WP-2.2c, WP-2.3): a 4:3 crop, then the supplier's logo
 * and name and the photo's real appreciation and view counts (each hidden at 0; display only, never
 * ranking). The caption shows on hover but nothing is hover-only.
 * An album is one card with its number of photos (owner 2026-12-30).
 * A plain click opens the album or the photo viewer in place (WP-2.2); the link still works for new tabs.
 */
export function FeedCard({ item, eager = false, first = false, onOpen }: { item: FeedItem; eager?: boolean; /** Seen first on a phone: sent before the photos further down. */ first?: boolean; onOpen?: () => void }) {
  const profile = `/suppliers/${item.supplier.slug}`
  const photo = `${profile}#photo-${item.id}`
  const album = cardAlbum(item)
  const title = album?.title ?? item.caption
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
        <FadeImage
          src={item.image.url}
          srcSet={item.image.srcset ?? undefined}
          sizes={IMAGE_SIZES.grid}
          alt={item.alt_text ?? item.caption ?? `Work by ${item.supplier.name}`}
          width={item.image.width ?? undefined}
          height={item.image.height ?? undefined}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={first ? 'high' : undefined}
          decoding="async"
          className="aspect-[4/3] w-full object-cover group-hover:scale-[1.02] group-focus-visible:scale-[1.02]"
        />
        {/* Light wash on hover and focus (MOTION_DESIGN_GUIDELINES §3); the supplier line below stays for touch. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/10 group-focus-visible:bg-black/10" />
        {album && (
          <span role="img" aria-label={`Album, ${item.photos} photos`} className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
            <ImagesIcon aria-hidden="true" className="size-4" />{item.photos}
          </span>
        )}
        {title && (
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-10 text-sm font-semibold text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
            {title}
          </span>
        )}
      </Link>
      <div className="mt-2 flex items-center gap-2">
        <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-xs font-bold text-white">
          {item.supplier.logo_url ? <img src={item.supplier.logo_url} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : item.supplier.name.charAt(0).toUpperCase()}
        </span>
        {item.collaborators?.length ? (
          // Behance "Multiple Owners" (WP-2.17): the owner plus accepted credits on this photo's album.
          <CollaboratorsPopover owner={{ name: item.supplier.name, slug: item.supplier.slug, logo_url: item.supplier.logo_url }} collaborators={item.collaborators} className="min-w-0" />
        ) : (
          <Link href={profile} className="-my-3 min-w-0 truncate py-3 text-sm font-bold hover:underline">{item.supplier.name}</Link>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-3 text-xs font-semibold text-muted-foreground">
          <Count n={item.appreciations} label="appreciations" icon={<ThumbsUpIcon aria-hidden="true" className="size-4" />} />
          <Count n={item.views} label="views" wide icon={<EyeIcon aria-hidden="true" className="size-4" />} />
        </span>
      </div>
    </article>
  )
}

/** `wide`: left out on phones, where the supplier's name needs the room. */
export function Count({ n, label, icon, wide = false }: { n: number; label: string; icon: ReactNode; wide?: boolean }) {
  if (n <= 0) return null
  return <span role="img" aria-label={`${n.toLocaleString('en')} ${label}`} className={cn('items-center gap-1', wide ? 'hidden sm:flex' : 'flex')}>{icon}{compactCount(n)}</span>
}

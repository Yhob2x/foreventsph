import { Link } from '@inertiajs/react'
import { FadeImage } from '@/components/public/fade-image'
import { HeroSlideText, type SlideProps } from '@/components/public/hero-slide-text'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { FeedItem } from '@/lib/public/feed'

/** Top of each column by its distance from the middle: they step up and down, clear of the headline. */
const TOPS = [40, 24, 60, 24, 60]
/** Photos get paler toward the sides, so the wall fades out instead of stopping. */
const FADE = ['', '', '', 'opacity-75', 'opacity-45']
/** Columns that fit beside the headline: 3 on phones, up to 9 on wide screens. */
const SHOWN = ['', '', 'hidden @3xl:block', 'hidden @5xl:block', 'hidden @7xl:block']
/** Column and row, from the middle outward; the outer columns hold two. */
const PLACES = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [-3, 0], [3, 0], [-4, 0], [4, 0], [-3, 1], [3, 1], [-4, 1], [4, 1]]
const card = 'block h-32 w-28 overflow-hidden rounded-xl'
const lit = 'transition-[opacity,transform,box-shadow] duration-300 group-hover:opacity-100 group-focus-visible:opacity-100'

/**
 * Second slide of the home hero (WP-9.38, WP-9.40): a wall of work: admin picks first, then the feed in its own order
 * (suppliers take turns, never by payment; useWallWorks). Places without work stay plain tiles; nothing is made up.
 * The columns fade in from the middle each time the slide comes into view (`inert` marks a slide out of view).
 */
export function SupplierWall({ works, ...text }: SlideProps & { works: FeedItem[] }) {
  return (
    <div className="relative flex flex-1 flex-col [--step:118px] @3xl:[--step:128px]">
      <ul aria-label="Work by suppliers" className="contents">
        {PLACES.map(([column, row], i) => {
          const work = works[i]
          const side = Math.abs(column)
          return (
            <li
              key={i}
              aria-hidden={work ? undefined : true}
              className={cn('absolute left-1/2 w-28 motion-safe:transition-[opacity,translate] motion-safe:duration-700 motion-safe:ease-out motion-safe:in-[[inert]]:translate-y-6 motion-safe:in-[[inert]]:opacity-0', SHOWN[side])}
              style={{ marginLeft: `calc(${column} * var(--step) - 3.5rem)`, top: TOPS[side] + row * 164, transitionDelay: `${side * 90 + row * 120}ms` }}
            >
              {row === 0 && <span aria-hidden="true" className="absolute inset-x-0 bottom-full mb-3 h-32 rounded-xl bg-linear-to-t from-muted to-transparent" />}
              {work ? (
                <Link href={`/suppliers/${work.supplier.slug}`} aria-label={`${work.supplier.name}, open profile`} className="group block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  <span className={cn(card, lit, FADE[side], 'bg-muted group-hover:shadow-2xl motion-safe:group-hover:[transform:perspective(420px)_translateY(-4px)_rotateY(var(--tilt))]')} style={{ '--tilt': `${column > 0 ? -22 : 22}deg` } as React.CSSProperties}>
                    <FadeImage src={work.image.url} srcSet={work.image.srcset ?? undefined} sizes="112px" alt="" decoding="async" className="size-full object-cover object-[50%_20%]" />
                  </span>
                  <span className="mt-1.5 block truncate text-center text-xs text-muted-foreground group-hover:text-foreground">{work.supplier.name}</span>
                  {row === 1 && <span aria-hidden="true" className="absolute top-full left-1/2 mt-2 h-32 border-l border-dashed border-input mask-b-from-0% transition-colors group-hover:border-primary" />}
                </Link>
              ) : <span className={cn(card, FADE[side], 'bg-muted')} />}
            </li>
          )
        })}
      </ul>
      <HeroSlideText {...text} quiet className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 pt-54 pb-5 text-center @2xl:px-6">
        <Button asChild className="h-11 px-6"><Link href="/?view=suppliers">See all suppliers</Link></Button>
      </HeroSlideText>
    </div>
  )
}

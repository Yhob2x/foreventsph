import { useEffect, useRef, type ReactNode } from 'react'
import { tabBarClass } from '@/components/profile/tab-class'
import { FadeImage } from '@/components/public/fade-image'
import { cn } from '@/lib/utils'

type ProfileLayoutProps = {
  name: string
  bannerUrl?: string | null
  /** Owner-only control over the banner (bottom-right), e.g. "Upload a cover photo". */
  bannerAction?: ReactNode
  avatarUrl?: string | null
  /** Owner-only control on the avatar, e.g. a "Change logo" button. */
  avatarAction?: ReactNode
  /** Left info column under the name (UI_UX_GUIDELINES §9, §11.1). */
  side: ReactNode
  /**
   * Low header for the owner's work tabs, so the tools start near the top of the screen: a low banner on desktop;
   * below it only a small logo and the name on one line. The logo and cover are edited on the Work tab there.
   */
  compact?: boolean
  children: ReactNode
}

/**
 * Behance-style profile (ADR-0005): full-width banner, round avatar overlapping it, a left info
 * column and a right content column with tabs. Used by the public profile and the owner's editor.
 */
export function ProfileLayout({ name, bannerUrl, bannerAction, avatarUrl, avatarAction, side, compact = false, children }: ProfileLayoutProps) {
  return (
    <div>
      <div className={cn('relative overflow-hidden bg-muted', compact ? 'hidden h-28 lg:block' : bannerUrl ? 'h-32 sm:h-[310px]' : 'h-24 sm:h-40')}>
        {bannerUrl && <FadeImage key={bannerUrl} src={bannerUrl} alt="" fetchPriority="high" className="h-full w-full object-cover" />}
        {bannerAction && <div className="absolute right-4 bottom-4 sm:right-8 sm:bottom-6">{bannerAction}</div>}
      </div>
      <div className={cn('mx-auto grid w-full max-w-[1600px] px-4 pb-16 sm:px-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12 lg:px-8', compact ? 'gap-2' : 'gap-5')}>
        <aside className={compact ? 'mt-3 flex min-w-0 items-center gap-3 lg:-mt-16 lg:block' : '-mt-12 sm:-mt-16'}>
          <div className={cn('relative', compact ? 'size-10 shrink-0 lg:size-32' : 'size-24 sm:size-32')}>
            <div className={cn('size-full overflow-hidden rounded-full border-white bg-muted shadow-sm', compact ? 'lg:border-4' : 'border-4')}>
              {avatarUrl ? (
                <FadeImage key={avatarUrl} src={avatarUrl} alt="" className="size-full object-cover" />
              ) : (
                <span aria-hidden="true" className={cn('flex size-full items-center justify-center bg-foreground font-bold text-white', compact ? 'text-lg lg:text-4xl' : 'text-4xl')}>
                  {name.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            {avatarAction && <div className={cn('absolute right-0 bottom-0', compact && 'hidden lg:block')}>{avatarAction}</div>}
          </div>
          <h1 className={cn('font-bold tracking-tight', compact ? 'truncate text-lg lg:mt-4 lg:text-3xl lg:break-words lg:whitespace-normal' : 'mt-3 text-2xl break-words sm:mt-4 sm:text-3xl')}>{name}</h1>
          {side}
        </aside>
        <div className="min-w-0 lg:pt-8">{children}</div>
      </div>
    </div>
  )
}

/** Underlined bar of links to the owner's pages; looks like the public profile's tabs. The open page has aria-current, or its tab has when the page has none of its own. */
export function ProfileNav({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const nav = useRef<HTMLElement>(null)
  // On phones the bar scrolls sideways: keep the open page's link in view. The links get wider after the first paint
  // (web font, count badges), so measure again whenever one changes size.
  useEffect(() => {
    const bar = nav.current
    if (!bar) return
    const showOpen = () => {
      const link = bar.querySelector<HTMLElement>('[aria-current]')
      if (link) bar.scrollLeft = link.offsetLeft - bar.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2
    }
    showOpen()
    const sizes = new ResizeObserver(showOpen)
    for (const item of [bar, ...bar.children]) sizes.observe(item)
    return () => sizes.disconnect()
  }, [])
  return (
    <nav ref={nav} aria-label={label} className={cn(tabBarClass, className)}>
      {children}
    </nav>
  )
}

/** One line in the left info column: icon + text (or an "+ Add …" action for the owner). */
export function InfoRow({ icon, className, children }: { icon: ReactNode; className?: string; children: ReactNode }) {
  return (
    <li className={cn('flex items-start gap-3 py-1.5 text-sm', className)}>
      <span aria-hidden="true" className="mt-0.5 text-muted-foreground [&_svg]:size-4">{icon}</span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  )
}

/** CSS-columns masonry. DOM order is the reading and keyboard order (UI_UX_GUIDELINES §9). */
export function Masonry({ children }: { children: ReactNode }) {
  return <div className="columns-2 gap-3 sm:gap-5 lg:columns-3 2xl:columns-4 [&>*]:mb-3 sm:[&>*]:mb-5 [&>*]:break-inside-avoid">{children}</div>
}

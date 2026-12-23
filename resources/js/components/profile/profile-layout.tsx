import { useEffect, useRef, type ReactNode } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import { cn } from '@/lib/utils'

type ProfileLayoutProps = {
  name: string
  bannerUrl?: string | null
  bannerSrcSet?: string | null
  /** Owner-only control over the banner (bottom-right), e.g. "Upload a cover photo". */
  bannerAction?: ReactNode
  avatarUrl?: string | null
  /** Owner-only control on the avatar, e.g. a "Change logo" button. */
  avatarAction?: ReactNode
  /** Left info column under the name (UI_UX_GUIDELINES §9, §11.1). */
  side: ReactNode
  /** Low banner for the owner's work tabs, so the tools start near the top of the screen. */
  compact?: boolean
  /** Public profile: the banner leaves room for the name on low screens, and the info column stays in view on desktop. */
  landing?: boolean
  children: ReactNode
}

/**
 * Behance-style profile (ADR-0005): full-width banner, round avatar overlapping it, a left info
 * column and a right content column with tabs. Used by the public profile and the owner's editor.
 */
export function ProfileLayout({ name, bannerUrl, bannerSrcSet, bannerAction, avatarUrl, avatarAction, side, compact = false, landing = false, children }: ProfileLayoutProps) {
  return (
    <div>
      <div className={cn('relative overflow-hidden bg-muted', compact ? 'h-20 sm:h-28' : bannerUrl ? (landing ? 'h-40 sm:h-[clamp(160px,calc(50vh-140px),310px)]' : 'h-40 sm:h-[310px]') : 'h-32 sm:h-40')}>
        {bannerUrl && <FadeImage key={bannerUrl} src={bannerUrl} srcSet={bannerSrcSet ?? undefined} sizes="max(100vw, 800px)" alt="" fetchPriority="high" className="h-full w-full object-cover" />}
        {bannerAction && <div className="absolute right-4 bottom-4 sm:right-8 sm:bottom-6">{bannerAction}</div>}
      </div>
      <div className="mx-auto grid w-full max-w-[1600px] gap-8 px-4 pb-16 sm:px-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12 lg:px-8">
        <aside className={cn('-mt-14 sm:-mt-16', landing && 'lg:sticky lg:top-20 lg:self-start')}>
          <div className="relative size-28 sm:size-32">
            <div className="size-full overflow-hidden rounded-full border-4 border-white bg-muted shadow-sm">
              {avatarUrl ? (
                <FadeImage key={avatarUrl} src={avatarUrl} alt="" className="size-full object-cover" />
              ) : (
                <span aria-hidden="true" className="flex size-full items-center justify-center bg-foreground text-4xl font-bold text-white">
                  {name.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            {avatarAction && <div className="absolute right-0 bottom-0">{avatarAction}</div>}
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight break-words">{name}</h1>
          {side}
        </aside>
        <div className="min-w-0 lg:pt-8">{children}</div>
      </div>
    </div>
  )
}

/** Underlined tab bar (Behance profile tabs). Items are buttons (in-page) or links (other pages). */
export function ProfileTabs({ label, children }: { label: string; children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null)
  // On phones the bar scrolls sideways: start with the open tab in view.
  useEffect(() => {
    const bar = list.current
    const tab = bar?.querySelector<HTMLElement>('[aria-current="page"]')
    if (bar && tab) bar.scrollLeft = tab.offsetLeft - bar.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2
  }, [])
  return (
    <div ref={list} role="tablist" aria-label={label} className="flex gap-6 overflow-x-auto border-b border-border">
      {children}
    </div>
  )
}

/** One line in the left info column: icon + text (or an "+ Add …" action for the owner). */
export function InfoRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-h-8 items-start gap-3 text-sm">
      <span aria-hidden="true" className="mt-0.5 text-muted-foreground [&_svg]:size-4">{icon}</span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  )
}

/** CSS-columns masonry. DOM order is the reading and keyboard order (UI_UX_GUIDELINES §9). */
export function Masonry({ children }: { children: ReactNode }) {
  return <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 2xl:columns-4 [&>*]:mb-5 [&>*]:break-inside-avoid">{children}</div>
}

import { ChevronLeftIcon, ChevronRightIcon } from 'dafyn'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { scrollBehavior } from '@/lib/motion/reduced-motion'
import { cn } from '@/lib/utils'

/**
 * Sideways row with a visible cue (UX_UI_AUDIT G-12): from `lg`, an edge fade and a round button on each side
 * that has more to show. Phones keep the native swipe. The buttons are for the mouse only: keyboard focus
 * already scrolls each item into view, so they stay out of the tab order and away from screen readers.
 */
export function ScrollRow({ as: Tag = 'div', label, className, children }: {
  as?: 'div' | 'nav'
  label?: string
  /** Classes for the scrolling element (gap, padding, snap). */
  className?: string
  children: ReactNode
}) {
  const scroller = useRef<HTMLElement | null>(null)
  const [edges, setEdges] = useState({ start: false, end: false })
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const update = () => setEdges({ start: el.scrollLeft > 4, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
    update()
    el.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(el)
    for (const child of el.children) observer?.observe(child)
    return () => {
      el.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [children])
  const scrollBy = (direction: 1 | -1) => {
    const el = scroller.current
    el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: scrollBehavior() })
  }
  const edge = (side: 'start' | 'end') => (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-y-0 hidden w-20 items-center lg:flex', side === 'start' ? 'left-0 justify-start bg-gradient-to-r' : 'right-0 justify-end bg-gradient-to-l', 'from-white via-white/80 to-transparent')}>
      <button
        type="button"
        tabIndex={-1}
        onClick={() => scrollBy(side === 'start' ? -1 : 1)}
        className="pointer-events-auto flex size-10 items-center justify-center rounded-full border border-border bg-white text-foreground shadow-sm transition-colors duration-150 hover:bg-muted active:scale-95"
      >
        {side === 'start' ? <ChevronLeftIcon className="size-5" /> : <ChevronRightIcon className="size-5" />}
      </button>
    </div>
  )
  // The row is `relative`, so screen-reader-only text in its items scrolls with it instead of widening the page.
  return (
    <div className="relative min-w-0 flex-1">
      <Tag ref={(el: HTMLElement | null) => { scroller.current = el }} aria-label={label} className={cn('relative overflow-x-auto', className)}>
        {children}
      </Tag>
      {edges.start && edge('start')}
      {edges.end && edge('end')}
    </div>
  )
}

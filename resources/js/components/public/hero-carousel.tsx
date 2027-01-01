import { ChevronLeftIcon, ChevronRightIcon } from 'dafyn'
import { useRef, useState, type ReactNode } from 'react'
import { HomeHero } from '@/components/public/home-hero'
import type { HeroSlide, SlideProps } from '@/components/public/hero-slide-text'
import { PlanSlide } from '@/components/public/plan-slide'
import { SupplierWall } from '@/components/public/supplier-wall'
import { scrollBehavior } from '@/lib/motion/reduced-motion'
import { cn } from '@/lib/utils'
import type { FeedItem } from '@/lib/public/feed'

const NAMES: Record<HeroSlide['key'], string> = { welcome: 'Welcome', suppliers: 'Suppliers', planner: 'Event planner' }
const arrow = 'inline-flex size-11 items-center justify-center rounded-full border border-input bg-background outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'

/**
 * Home's opening for guests (WP-9.38), with the slides, texts and photos admins set (WP-9.39). The browser's own
 * sideways scrolling moves the slides, so a finger swipe works; it never moves by itself. The arrows go round.
 */
export function HeroCarousel({ slides, area, photos, works = [], preview = false }: { slides: HeroSlide[]; area: string; photos: string[]; works?: FeedItem[]; /** On the admin page, which has its own h1. */ preview?: boolean }) {
  const track = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(0)
  const index = Math.min(scrolled, slides.length - 1)
  const go = (to: number) => track.current?.scrollTo({ left: ((to + slides.length) % slides.length) * track.current.clientWidth, behavior: scrollBehavior() })
  const body: Record<HeroSlide['key'], (props: SlideProps) => ReactNode> = {
    welcome: (props) => <HomeHero {...props} photos={photos} />,
    suppliers: (props) => <SupplierWall {...props} works={works} />,
    planner: (props) => <PlanSlide {...props} />,
  }

  return (
    <section aria-labelledby={`hero-${slides[0].key}`} aria-roledescription="carousel" className={cn('@container transition-colors duration-500 motion-reduce:transition-none', slides[index].key === 'suppliers' ? 'bg-background' : 'bg-brand-subtle/50')}>
      <div
        ref={track}
        onScroll={({ currentTarget: el }) => setScrolled(Math.round(el.scrollLeft / (el.clientWidth || 1)))}
        className="flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overflow-y-hidden overscroll-x-contain [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, i) => (
          // The slide out of view takes no focus and is not read out.
          <div key={slide.key} role="group" aria-label={`${NAMES[slide.key]}, ${i + 1} of ${slides.length}`} inert={i !== index} className="flex w-full shrink-0 snap-start flex-col overflow-hidden">
            {body[slide.key]({ slide, area, heading: i === 0 && !preview ? 'h1' : 'h2' })}
          </div>
        ))}
      </div>
      {slides.length > 1 ? (
        <div className="flex items-center justify-center gap-1 pb-2 pointer-fine:gap-2">
          <button type="button" aria-label="Previous slide" onClick={() => go(index - 1)} className={arrow}><ChevronLeftIcon aria-hidden="true" className="size-5" /></button>
          {slides.map((slide, i) => (
            <button key={slide.key} type="button" aria-label={`Show slide ${i + 1}: ${NAMES[slide.key]}`} aria-current={i === index ? 'true' : undefined} onClick={() => go(i)} className="group inline-flex h-11 w-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-fine:w-8">
              <span className={cn('h-2 rounded-full transition-all motion-reduce:transition-none', i === index ? 'w-7 bg-primary' : 'w-2 bg-foreground/50 group-hover:bg-foreground')} />
            </button>
          ))}
          <button type="button" aria-label="Next slide" onClick={() => go(index + 1)} className={arrow}><ChevronRightIcon aria-hidden="true" className="size-5" /></button>
        </div>
      ) : <div className="h-6" />}
    </section>
  )
}

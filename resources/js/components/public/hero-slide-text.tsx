import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** One slide of the home hero as an admin set it (App\Services\Discovery\HomeHero, WP-9.39). */
export type HeroSlide = { key: 'welcome' | 'suppliers' | 'planner'; enabled: boolean; title: string; accent: string; text: string }

/** `heading`: h1 on the first slide of Home, so the page always has one. `{place}` in the text becomes the open area. */
export type SlideProps = { slide: HeroSlide; area: string; heading: 'h1' | 'h2' }

/** Headline, line of text and buttons: the same rhythm on every slide. Sizes follow the hero's own width (@), so the admin preview is true. */
export function HeroSlideText({ slide, area, heading: Heading, stacked, quiet, className, children }: SlideProps & { /** The teal part starts on its own line. */ stacked?: boolean; /** The second part is grey, on its own line. */ quiet?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <Heading id={`hero-${slide.key}`} className="text-3xl leading-[1.08] font-bold tracking-tight text-balance break-words @2xl:text-5xl @5xl:text-6xl">
        {slide.title}{slide.accent && <> <span className={cn(quiet ? 'block text-muted-foreground' : 'text-brand-strong', stacked && '@3xl:block')}>{slide.accent}</span></>}
      </Heading>
      <p className="mt-3 max-w-lg text-base text-balance break-words text-muted-foreground @2xl:mt-4 @2xl:text-lg">{slide.text.replaceAll('{place}', area)}</p>
      <div className={cn('mt-5 flex flex-wrap justify-center gap-3 @2xl:mt-7', stacked && '@3xl:justify-start')}>{children}</div>
    </div>
  )
}

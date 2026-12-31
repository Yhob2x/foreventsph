import { Link } from '@inertiajs/react'
import { FadeImage } from '@/components/public/fade-image'
import { HeroSlideText, type SlideProps } from '@/components/public/hero-slide-text'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// The garland is drawn 1920px wide and centered: four swags of 480px, each tied to the line under the header.
const SWAG = 480
const SWAGS = [0, 1, 2, 3]
const SAG = 64
const COLORS = ['#0f766e', '#a9d5ce', '#e9b872', '#5fa9a0', '#cfe6e2']
/** Where photos hang, from the middle outward, so a few photos stay in view: x, thread length, tilt. */
const SPOTS = [[800, 34, -2], [1120, 22, 2], [640, 14, 1.5], [1280, 40, -1.5], [320, 30, 2], [1600, 16, -2], [160, 18, -1.5], [1760, 32, 1.5]]

/** How far the line hangs down at x. */
const drop = (x: number) => { const t = (x % SWAG) / SWAG; return 4 * SAG * t * (1 - t) }

/**
 * First slide of the home hero (WP-9.38): fiesta banderitas with the owner's own photos from storage/app/public/hero,
 * never a supplier's work. Without photos the pennants hang alone.
 */
export function HomeHero({ photos, ...text }: SlideProps & { photos: string[] }) {
  const hung = SPOTS.slice(0, photos.length)
  const pennants = SWAGS.flatMap((s) => Array.from({ length: 11 }, (_, i) => s * SWAG + (i + 1) * 40)).filter((x) => hung.every(([at]) => Math.abs(at - x) > 72))

  return (
    <>
      {/* Phones look at the middle of a swag, where two photos hang; wider screens at the knot between two. */}
      <div aria-hidden="true" className={cn('relative left-1/2 w-[1920px] shrink-0 -translate-x-[720px] @2xl:-translate-x-1/2', photos.length > 0 ? 'h-[260px]' : 'h-[150px]')}>
        {/* A second, paler line behind the first gives the garland depth. */}
        <svg width="1920" height="150" viewBox="0 0 1920 150" fill="none" className="absolute inset-0 opacity-35">
          {[-1, 0, 1, 2, 3].flatMap((s) => Array.from({ length: 7 }, (_, i) => {
            const [x, y] = [(s + 0.5) * SWAG + (i + 1) * 60, 1.6 * drop((i + 1) * 60)]
            return <path key={x} d={`M${x - 10} ${y - 1}h20L${x} ${y + 24}Z`} fill={COLORS[(i + 1) % 2 ? 3 : 1]} />
          }))}
          <path d={[-1, 0, 1, 2, 3].map((s) => `M${(s + 0.5) * SWAG} 0Q${(s + 1) * SWAG} ${3.2 * SAG} ${(s + 1.5) * SWAG} 0`).join('')} stroke="#5fa9a0" />
        </svg>
        <svg width="1920" height="116" viewBox="0 0 1920 116" fill="none" className="absolute inset-0">
          {pennants.map((x, i) => {
            const y = drop(x)
            return <path key={x} d={`M${x - 13} ${drop(x - 13)}L${x + 13} ${drop(x + 13)}L${x} ${y + 34}Z`} fill={COLORS[i % COLORS.length]} />
          })}
          {hung.map(([x, thread]) => <path key={x} d={`M${x} ${drop(x)}v${thread}`} stroke="#0b5750" strokeOpacity=".5" />)}
          <path d={SWAGS.map((s) => `M${s * SWAG} 0Q${(s + 0.5) * SWAG} ${2 * SAG} ${(s + 1) * SWAG} 0`).join('')} stroke="#0b5750" strokeWidth="1.5" />
        </svg>
        {hung.map(([x, thread, tilt], i) => (
          <div key={photos[i]} className="absolute origin-top" style={{ left: x - 64, top: drop(x) + thread, rotate: `${tilt}deg` }}>
            <div className="hero-sway h-40 w-32 origin-top overflow-hidden rounded-md border-4 border-white bg-muted shadow-md" style={{ animationDelay: `${i * 70}ms` }}>
              <FadeImage src={photos[i]} alt="" decoding="async" className="size-full object-cover" />
            </div>
          </div>
        ))}
      </div>
      <HeroSlideText {...text} className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pt-5 pb-5 text-center @2xl:px-6">
        <Button asChild className="h-11 px-6"><a href="#feed-heading">Explore work</a></Button>
        <Button asChild variant="outline" className="h-11 px-6"><Link href="/supplier/register">List your business</Link></Button>
      </HeroSlideText>
    </>
  )
}

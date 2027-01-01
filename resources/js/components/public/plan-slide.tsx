import { Link } from '@inertiajs/react'
import { CheckIcon } from 'dafyn'
import { CalendarPage } from '@/components/event-plans/plan-cover'
import { HeroSlideText, type SlideProps } from '@/components/public/hero-slide-text'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const TASKS = [['Visit the venue', true], ['Taste the cake', true], ['Send the invitations', false]] as const
const EXAMPLE_DATE = `${new Date().getFullYear() + 1}-06-19`
const paper = 'rounded-lg border border-border bg-background p-5 shadow-md'

/** Third slide of the home hero (WP-9.38): the event planner, beside a plan that says it is an example and names nobody. */
export function PlanSlide(text: SlideProps) {
  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-5 px-4 pt-6 pb-4 @2xl:px-6 @3xl:grid-cols-2 @3xl:gap-12 @5xl:px-8">
      <HeroSlideText {...text} stacked className="flex flex-col items-center text-center @3xl:items-start @3xl:text-left">
        <Button asChild className="h-11 px-6"><Link href="/event-planner">See the planner</Link></Button>
        <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/event-requests/new">Ask for offers</Link></Button>
      </HeroSlideText>
      {/* Not on phones: every slide is as high as the highest, and the work below matters more. */}
      <figure className="relative mx-auto hidden w-full max-w-72 @2xl:block @3xl:h-[310px] @3xl:max-w-md">
        <div className={cn(paper, '@3xl:absolute @3xl:top-2 @3xl:left-0 @3xl:w-80 @3xl:-rotate-3')}>
          <figcaption className="text-xs text-muted-foreground">An example plan</figcaption>
          <p className="mt-0.5 text-lg font-bold">Garden wedding</p>
          <ul className="mt-3 space-y-2.5 text-sm">
            {TASKS.map(([task, done]) => (
              <li key={task} className="flex items-center gap-3">
                <span className={cn('inline-flex size-5 shrink-0 items-center justify-center rounded-full border', done ? 'border-primary bg-primary text-white' : 'border-input')}>{done && <CheckIcon aria-hidden="true" className="size-3" />}</span>
                {task}<span className="sr-only">{done ? ', done' : ', to do'}</span>
              </li>
            ))}
          </ul>
        </div>
        <CalendarPage date={EXAMPLE_DATE} className="absolute top-0 right-4 hidden rotate-6 shadow-md @3xl:flex @5xl:right-6" />
        <div className={cn(paper, 'absolute right-0 bottom-3 z-10 hidden w-80 rotate-2 @3xl:block')}>
          <p className="flex items-baseline justify-between text-sm"><span className="font-semibold">Budget</span><span className="text-muted-foreground tabular-nums">₱60,000 of ₱150,000 paid</span></p>
          <div aria-hidden="true" className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#e9b872]/40"><div className="h-full w-2/5 rounded-full bg-primary" /></div>
        </div>
      </figure>
    </div>
  )
}

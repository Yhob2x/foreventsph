import { Link, usePage } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDaysIcon, CheckIcon, ClipboardListIcon, CrownPartyIcon, ImageIcon, StoreFrontIcon, UsersIcon, WalletIcon } from 'dafyn'
import { CalendarPage, PlanCover } from '@/components/event-plans/plan-cover'
import { planGridClass, PublishedPlanCard } from '@/components/event-plans/published-plan-card'
import { Progress } from '@/components/planner/tab-header'
import { PartsBar } from '@/components/planner/visuals'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { eventPlanKeys, listPublishedPlans } from '@/lib/event-plans'

const STEPS = [
  ['Start with a name', 'Give your plan a name and choose the event type. Add the date, town, guests and budget now or later.'],
  ['Work through the checklist', 'Your plan starts with a checklist, a timeline and budget lines. Change, add or remove anything.'],
  ['Find and compare suppliers', 'Add suppliers that serve your town, keep private notes and send inquiries from your plan.'],
]
const WAYS = [
  { icon: ClipboardListIcon, title: 'Plan it yourself', text: 'You choose each supplier and keep track of everything in one plan.', href: '/account/plans/new', label: 'Make a plan' },
  { icon: CrownPartyIcon, title: 'Hire one organizer', text: 'One organizer brings all suppliers and takes care of the details, for one price.', href: '/full-packages', label: 'See full packages' },
  { icon: StoreFrontIcon, title: 'Ask several suppliers', text: 'Describe your event once. Suppliers that fit send you proposals.', href: '/account/event-requests/new', label: 'Ask for offers' },
]
const PARTS = [
  { icon: ClipboardListIcon, title: 'Checklist', text: 'Tasks by group, with dates that follow your event date.' },
  { icon: WalletIcon, title: 'Budget', text: 'What you planned next to what you spent. You record payments yourself; foreventsPh does not take payments.' },
  { icon: StoreFrontIcon, title: 'Suppliers', text: 'Suggestions with the reason for each one. Choosing a supplier in your plan is not a booking.' },
  { icon: ImageIcon, title: 'Inspiration', text: 'Collect supplier photos and your own ideas in groups.' },
  { icon: CalendarDaysIcon, title: 'Timeline', text: 'Milestones, supplier deadlines and payment reminders in order.' },
  { icon: UsersIcon, title: 'Planning together', text: 'Invite people to edit with you, or only to look.' },
]
const EXAMPLE_COLORS = ['#b4532a', '#f3d9b1', '#0f766e']
const EXAMPLE_DATE = `${new Date().getFullYear() + 1}-06-19`

/** What a plan looks like, drawn with the plan's own parts. It says that it is an example, and names nobody. */
function ExamplePlan() {
  return (
    <figure className="overflow-hidden rounded-xl border border-border">
      <PlanCover colors={EXAMPLE_COLORS} eventType="wedding" className="h-44 sm:h-52" />
      <div className="px-5 pb-6 sm:px-6">
        <div className="flex items-end gap-4">
          <CalendarPage date={EXAMPLE_DATE} className="relative -mt-12 ring-4 ring-background" />
          <figcaption className="min-w-0 pb-1"><span className="block text-xl font-semibold">Garden wedding</span><span className="text-sm text-muted-foreground">An example plan</span></figcaption>
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
          <Progress done={12} total={20} percent={60} />
          <PartsBar parts={[{ label: 'Paid', value: 60, text: '₱60,000', color: 'bg-brand-hover' }, { label: 'Still to pay', value: 45, text: '₱45,000', color: 'bg-chart-3' }, { label: 'Not planned yet', value: 45, text: '₱45,000', color: 'bg-muted' }]} />
        </div>
        <ul className="mt-6 flex flex-wrap gap-2 text-sm">
          {[['venues', 'Venue'], ['catering', 'Catering'], ['photography', 'Photography'], ['cakes-desserts', 'Cake']].map(([slug, name], i) => (
            <li key={slug} className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5"><ServiceIcon slug={slug} className="size-4 text-brand-strong" />{name}{i < 2 && <><CheckIcon aria-hidden="true" className="size-4 text-success" /><span className="sr-only">chosen</span></>}</li>
          ))}
        </ul>
      </div>
    </figure>
  )
}

const newest = { sort: 'newest' } as const

/** What the event planner does (WP-6.1), for people who have no plan yet. */
export function EventPlannerPage() {
  usePublicSeo('Event planner', 'Plan your event in one place: a checklist, a budget, a timeline and suppliers that serve your town in Negros.')
  const { hasEventPlans, hasFullPackages } = usePage<{ hasEventPlans?: boolean; hasFullPackages?: boolean }>().props
  const ways = WAYS.filter((way) => way.href !== '/full-packages' || hasFullPackages)
  const plans = useQuery({ queryKey: eventPlanKeys.published(newest), queryFn: () => listPublishedPlans(newest) })
  const start = <Button asChild className="h-11 px-6"><Link href="/account/plans/new">Start planning</Link></Button>

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-5xl">Plan your event in one place</h1>
        <p className="mt-4 text-lg text-pretty text-muted-foreground">A checklist, a budget, a timeline and suppliers that serve your town in Negros. Your plan is private until you decide to share it.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {start}
          {hasEventPlans && <Button asChild variant="outline" className="h-11 px-6"><Link href="/event-plans">Browse event plans</Link></Button>}
        </div>
      </div>
      <ExamplePlan />
      </div>

      <section aria-labelledby="ways" className="mt-16 border-t border-border pt-10">
        <h2 id="ways" className="text-2xl font-semibold tracking-tight">{ways.length === 3 ? 'Three' : 'Two'} ways to your event</h2>
        <p className="mt-1 text-muted-foreground">{hasFullPackages ? 'Not sure? Start your own plan, then compare it with a full package in Budget.' : 'Not sure? Start your own plan. You can ask suppliers from it later.'}</p>
        <ul className={`mt-6 grid gap-5 ${ways.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {ways.map(({ icon: Icon, title, text, href, label }) => (
            <li key={title} className="relative flex flex-col rounded-lg border border-border p-5 transition-colors duration-150 hover:border-foreground/30">
              <Icon aria-hidden="true" className="size-8 text-brand-strong" />
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-1 mb-3 text-muted-foreground">{text}</p>
              <Link href={href} className="mt-auto inline-flex min-h-11 items-center font-semibold text-brand-strong underline-offset-4 after:absolute after:inset-0 after:rounded-lg hover:underline">{label}</Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps" className="mt-16 border-t border-border pt-10">
        <h2 id="steps" className="text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-6 grid gap-8 md:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-brand-subtle font-semibold text-brand-strong">{i + 1}</span>
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="parts" className="mt-16 border-t border-border pt-10">
        <h2 id="parts" className="text-2xl font-semibold tracking-tight">What is in your plan</h2>
        <ul className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {PARTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-brand-subtle"><Icon className="size-6 text-brand-strong" /></span>
              <div className="min-w-0"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{text}</p></div>
            </li>
          ))}
        </ul>
      </section>

      {/* Nothing here while no plan is published: an empty shelf would say nothing useful. */}
      {plans.data && plans.data.data.length > 0 && (
        <section aria-labelledby="shared" className="mt-16 border-t border-border pt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="shared" className="text-2xl font-semibold tracking-tight">Start from a shared plan</h2>
              <p className="mt-1 text-muted-foreground">Copy a plan and change it for your own event.</p>
            </div>
            <Link href="/event-plans" className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline-offset-4 hover:underline">See all event plans</Link>
          </div>
          <ul className={`mt-6 ${planGridClass}`}>
            {plans.data.data.slice(0, 4).map((plan) => <li key={plan.slug} className="min-w-0"><PublishedPlanCard plan={plan} /></li>)}
          </ul>
        </section>
      )}

      <section aria-labelledby="begin" className="mt-16 rounded-xl bg-muted px-6 py-10 text-center">
        <h2 id="begin" className="text-2xl font-semibold tracking-tight">Ready to begin?</h2>
        <p className="mx-auto mt-2 max-w-prose text-muted-foreground">You only need a customer account and a name for your plan.</p>
        <div className="mt-5">{start}</div>
      </section>
    </div>
  )
}

export default EventPlannerPage

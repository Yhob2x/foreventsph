import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { ColorSwatches } from '@/components/event-plans/color-swatches'
import { SETTING_LABEL } from '@/components/event-plans/plan-labels'
import { TaskMeta } from '@/components/planner/checklist-tab'
import { manilaToday } from '@/components/planner/event-form'
import { activityText, ASK_FIRST, clock, countdown, inquiryLine, planDate, planTime, startingPrice, SUPPLIER_STATUS_LABEL } from '@/components/planner/plan-text'
import { Progress, type PlanTabProps } from '@/components/planner/tab-header'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { eventPlanKeys, getPlanRecommendations, type Plan } from '@/lib/event-plans'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { peso } from '@/lib/format/price'

const ROWS = 5

function Card({ title, href, link, children }: { title: string; href?: string; link?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-lg border border-border p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {href && <Link href={href} preserveScroll className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">{link}</Link>}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  )
}

const Fact = ({ label, value }: { label: string; value: string }) => <div className="flex flex-wrap justify-between gap-x-4 py-1.5"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>

function Suggested({ plan }: { plan: Plan }) {
  const { data, isPending } = useQuery({ queryKey: eventPlanKeys.recommendations(plan.id), queryFn: () => getPlanRecommendations(plan.id) })
  // The first suggestion of each service that is still open.
  const picks = (data?.data ?? []).flatMap((group) => group.suggestions.slice(0, 1).map((entry) => ({ ...entry, category: group.category })))
  if (!isPending && picks.length === 0) return null
  return (
    <Card title="Suggested suppliers" href={`/account/plans/${plan.id}/recommendations`} link="See all">
      {isPending ? <div role="status"><span className="sr-only">Loading suggestions…</span><SkeletonText lines={4} className="gap-2" /></div> : <>
        <ul className="divide-y divide-border">
          {picks.map(({ supplier, category, reasons }) => (
            <li key={category.slug} className="py-2 text-sm">
              <p className="text-muted-foreground">{category.name}</p>
              <Link href={`/suppliers/${supplier.slug}`} className="inline-flex min-h-6 items-center text-base font-semibold break-words underline-offset-4 hover:underline">{supplier.name}</Link>
              <p>{[startingPrice(supplier), reasons[0]].filter(Boolean).join(' · ')}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">{ASK_FIRST}</p>
      </>}
    </Card>
  )
}

/** Shown once, right after "Use this plan". */
function CopiedPanel({ plan }: { plan: Plan }) {
  const steps = [
    [plan.event_date === null, 'settings', 'Choose a date', 'Your checklist and timeline get their dates from it.'],
    [plan.location === null, 'settings', 'Choose your town', 'We then suggest suppliers that serve it.'],
    [plan.suppliers.length > 0, 'suppliers', 'Check the suppliers', 'See who still fits your date and town, and find others where needed.'],
    [true, 'budget', 'Set your own budget', plan.budget_total || plan.budget.items.some((item) => item.planned_amount) ? 'Some amounts come from the plan you copied. Change them to yours.' : 'The plan you copied has no amounts. Write down what you want to spend.'],
  ] as const
  return (
    <section aria-labelledby="copied-heading" className="mb-6 rounded-lg bg-brand-subtle p-4 sm:p-6">
      <h2 id="copied-heading" className="text-xl font-semibold">This plan is yours now</h2>
      <p className="mt-1 text-sm">It is private and independent: changes you make stay here, and changes to the original never reach it. No supplier was contacted or booked.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.filter(([show]) => show).map(([, tab, title, text]) => (
          <li key={title} className="rounded-lg bg-white p-4 text-sm"><Link href={`/account/plans/${plan.id}/${tab}`} className="inline-flex min-h-11 items-center text-base font-semibold text-brand-strong underline">{title}</Link><p className="text-muted-foreground">{text}</p></li>
        ))}
      </ul>
    </section>
  )
}

export function OverviewTab({ plan, canEdit, isFreshCopy }: PlanTabProps & { isFreshCopy: boolean }) {
  const today = manilaToday()
  const base = `/account/plans/${plan.id}`
  const open = plan.tasks.filter((task) => !task.completed_at)
  // Tasks without a date come last, in the order of the checklist.
  const byDate = [...open].sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
  const overdue = byDate.filter((task) => task.due_date && task.due_date < today)
  const next = byDate.filter((task) => !overdue.includes(task))
  const { budget } = plan
  const cover = plan.inspirations.find((entry) => entry.photo?.url)?.photo
  const about = [
    ['Venue', plan.venue_name], ['Theme', plan.theme], ['Style', plan.style], ['Setting', plan.setting && SETTING_LABEL[plan.setting]],
  ].filter((row): row is [string, string] => !!row[1])
  const taskList = (tasks: typeof open) => (
    <ul className="divide-y divide-border">{tasks.slice(0, ROWS).map((task) => <li key={task.id} className="py-2"><p className="break-words">{task.title}</p><TaskMeta task={task} /></li>)}</ul>
  )

  return (
    <div>
      {isFreshCopy && <CopiedPanel plan={plan} />}
      {cover && (
        <figure className="mb-6">
          <FadeImage src={cover.url ?? undefined} srcSet={cover.srcset ?? undefined} sizes={IMAGE_SIZES.viewer} alt={cover.alt_text || cover.caption || `Work by ${cover.supplier.name}`} decoding="async" className="h-40 w-full rounded-lg object-cover sm:h-56" />
          <figcaption><Link href={`/suppliers/${cover.supplier.slug}`} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:underline">Photo by {cover.supplier.name}</Link></figcaption>
        </figure>
      )}
      {canEdit && (
        <nav aria-label="Quick actions" className="mb-4 flex flex-wrap gap-2">
          {([['suppliers', 'Add a supplier'], ['proposals', 'Ask for proposals'], ['guests', 'Add guests'], ['documents', 'Add a document'], ['people', 'Invite someone']] as const).map(([tab, label]) => (
            <Button key={tab} asChild variant="outline" className="h-11"><Link href={`${base}/${tab}`} preserveScroll>{label}</Link></Button>
          ))}
        </nav>
      )}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Progress" href={`${base}/checklist`} link="Open checklist"><Progress {...plan.progress} /></Card>
        <Card title="Countdown" href={`${base}/timeline`} link="Open timeline">
          <p className="text-2xl font-semibold">{countdown(plan.days_left)}</p>
          <p className="text-sm text-muted-foreground">{plan.event_date ? `${planDate(plan.event_date, 'long')}, ${plan.is_date_confirmed ? 'confirmed' : 'estimated'}` : 'Set a date to get due dates for your tasks.'}</p>
          {!plan.event_date && canEdit && <Button asChild variant="outline" className="mt-3 h-11"><Link href={`${base}/settings`}>Set the date</Link></Button>}
        </Card>
        <Card title="Budget" href={`${base}/budget`} link="Open budget">
          <dl className="text-sm">
            <Fact label="Target budget" value={peso(plan.budget_total) ?? 'Not set'} />
            <Fact label="Planned" value={peso(budget.planned) ?? '₱0'} />
            {canEdit && <Fact label="Actual cost" value={peso(budget.actual) ?? '₱0'} />}
            {canEdit && <Fact label="Still to pay" value={peso(budget.to_pay) ?? '₱0'} />}
          </dl>
          {budget.used_percent != null && <>
            <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${budget.is_overspent ? 'bg-destructive' : 'bg-brand'}`} style={{ width: `${Math.min(100, budget.used_percent)}%` }} /></div>
            <p className="mt-1 text-sm text-muted-foreground">{budget.used_percent}% of your budget used</p>
          </>}
          {budget.is_overspent ? <p className="mt-1 text-sm font-semibold text-destructive">Actual costs are over your budget.</p> : budget.is_overplanned && <p className="mt-1 text-sm font-semibold text-destructive">You planned more than your budget.</p>}
        </Card>
        {overdue.length > 0 && <Card title={`Overdue (${overdue.length})`} href={`${base}/checklist`} link="Open checklist">{taskList(overdue)}</Card>}
        <Card title="Next tasks" href={`${base}/checklist`} link="Open checklist">{next.length > 0 ? taskList(next) : <p className="text-sm text-muted-foreground">Nothing left to do.</p>}</Card>
        <Card title="Guests" href={`${base}/guests`} link="Open guests">
          {plan.guests.rows === 0 ? <p className="text-sm text-muted-foreground">No guest list yet.</p> : (
            <dl className="text-sm">
              <Fact label="On the list" value={plan.guests.seats.toLocaleString('en-PH')} />
              <Fact label="Coming" value={plan.guests.attending.toLocaleString('en-PH')} />
              <Fact label="No answer yet" value={(plan.guests.waiting + plan.guests.maybe).toLocaleString('en-PH')} />
            </dl>
          )}
        </Card>
        <Card title="Event day" href={`${base}/event-day`} link="Open event day">
          {plan.run_sheet.length === 0 ? <p className="text-sm text-muted-foreground">No program yet.</p> : (
            <ul className="divide-y divide-border text-sm">
              {(plan.run_sheet.some((entry) => entry.status !== 'done') ? plan.run_sheet.filter((entry) => entry.status !== 'done') : plan.run_sheet).slice(0, ROWS).map((entry) => <li key={entry.id} className="flex gap-3 py-2"><span className="w-20 shrink-0 text-muted-foreground tabular-nums">{clock(entry.starts_at)}</span><span className="min-w-0 break-words">{entry.title}</span></li>)}
            </ul>
          )}
        </Card>
        <Card title="Suppliers" href={`${base}/suppliers`} link="Open suppliers">
          {plan.suppliers.length === 0 ? <p className="text-sm text-muted-foreground">No suppliers in this plan yet.</p> : (
            <ul className="divide-y divide-border text-sm">
              {plan.suppliers.slice(0, ROWS).map((row) => (
                <li key={row.id} className="py-2">
                  <p className="font-semibold break-words">{row.supplier?.name ?? 'No longer available'}</p>
                  <p className="text-muted-foreground">{[row.category?.name, SUPPLIER_STATUS_LABEL[row.status], canEdit && inquiryLine(row)].filter(Boolean).join(' · ')}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {(about.length > 0 || plan.colors.length > 0) && (
          <Card title="Your event" href={canEdit ? `${base}/settings` : undefined} link="Change">
            <dl className="text-sm">{about.map(([label, value]) => <Fact key={label} label={label} value={value} />)}</dl>
            {plan.colors.length > 0 && <div className="mt-2"><ColorSwatches colors={plan.colors} /></div>}
          </Card>
        )}
        <Suggested plan={plan} />
        <Card title="Recent activity">
          {plan.activities.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
            <ul className="divide-y divide-border text-sm">
              {plan.activities.slice(0, 8).map((entry, i) => <li key={i} className="py-2"><p className="break-words">{activityText(entry)}</p><p className="text-xs text-muted-foreground">{planTime(entry.at)}</p></li>)}
            </ul>
          )}
        </Card>
      </div>
      {plan.description && <section aria-labelledby="about-heading" className="mt-8 max-w-prose"><h2 id="about-heading" className="text-lg font-semibold">About this event</h2><p className="mt-1 break-words whitespace-pre-line">{plan.description}</p></section>}
      {plan.source && (
        <p className="mt-8 text-sm text-muted-foreground">
          Started from {plan.source.slug ? <Link href={`/event-plans/${plan.source.slug}`} className="inline-flex min-h-6 items-center font-semibold underline">{plan.source.title ?? 'a shared plan'}</Link> : <span className="font-semibold">{plan.source.title ?? 'a shared plan'}</span>}
          {plan.source.creator_name && <> by {plan.source.creator_name}</>}.
        </p>
      )}
    </div>
  )
}

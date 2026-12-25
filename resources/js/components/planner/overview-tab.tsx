import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { ArrowRightIcon, ClockIcon, FileTextIcon, MailOpenIcon, PlusIcon, StoreFrontIcon, UserPlusIcon, UsersIcon, type DafynIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { ColorSwatches } from '@/components/event-plans/color-swatches'
import { SETTING_LABEL } from '@/components/event-plans/plan-labels'
import { TaskMeta } from '@/components/planner/checklist-tab'
import { manilaToday } from '@/components/planner/event-form'
import { activityText, ASK_FIRST, budgetParts, clock, guestParts, inquiryLine, OPEN_TILE, planTime, SUPPLIER_STATUS_LABEL } from '@/components/planner/plan-text'
import { SupplierLine } from '@/components/planner/supplier-line'
import { Progress, type PlanTabProps } from '@/components/planner/tab-header'
import { IconTile, Initials, PartsBar, Rail } from '@/components/planner/visuals'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonText } from '@/components/skeletons'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { eventPlanKeys, getPlanRecommendations, type Plan, type PlanSupplier, type PlanSupplierStatus } from '@/lib/event-plans'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { peso } from '@/lib/format/price'

const ROWS = 5
const ACTIONS: [tab: string, label: string, icon: DafynIcon][] = [
  ['suppliers', 'Add a supplier', StoreFrontIcon], ['proposals', 'Ask for proposals', MailOpenIcon], ['guests', 'Add guests', UsersIcon], ['documents', 'Add a document', FileTextIcon], ['people', 'Invite someone', UserPlusIcon],
]

function Block({ title, href, link, className, children }: { title: string; href?: string; link?: string; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={className ?? 'min-w-0'}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {href && <Link href={href} preserveScroll className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">{link}<ArrowRightIcon aria-hidden="true" className="size-4" /></Link>}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  )
}

/** Closest to a decision first; a refused or unavailable supplier leaves the service open. */
const RANK: Partial<Record<PlanSupplierStatus, number>> = { selected: 5, quoted: 4, contacted: 3, shortlisted: 2, suggested: 1 }
const rank = (row: PlanSupplier | null) => (row && RANK[row.status]) ?? 0
type Service = { slug: string; name: string; best: PlanSupplier | null; others: number }

function servicesOf(plan: Plan): Service[] {
  const services = new Map<string, { name: string; rows: PlanSupplier[] }>()
  for (const row of plan.suppliers) {
    const { slug, name } = row.category ?? { slug: 'other', name: 'Other' }
    if (!services.has(slug)) services.set(slug, { name, rows: [] })
    if (row.supplier && rank(row)) services.get(slug)!.rows.push(row)
  }
  for (const task of plan.tasks) {
    if (task.supplier_category && !task.completed_at && !services.has(task.supplier_category.slug)) services.set(task.supplier_category.slug, { name: task.supplier_category.name, rows: [] })
  }
  return [...services].map(([slug, { name, rows }]) => {
    const [best = null] = [...rows].sort((a, b) => rank(b) - rank(a))
    return { slug, name, best, others: Math.max(0, rows.length - 1) }
  }).sort((a, b) => rank(b.best) - rank(a.best))
}

/** Every service of the event as a picture: the supplier for it, or an open place. */
function ServiceBoard({ plan, base, canEdit }: { plan: Plan; base: string; canEdit: boolean }) {
  const services = servicesOf(plan)
  const filled = services.filter((service) => service.best)
  const open = services.filter((service) => !service.best)
  // The open places take the rest of the last row of pictures.
  const rest = ['lg:col-span-4', 'lg:col-span-3', 'lg:col-span-2', 'lg:col-span-1'][filled.length % 4]
  return (
    <Block title="Suppliers" href={`${base}/suppliers`} link="Open suppliers">
      {services.length === 0 ? <p className="text-sm text-muted-foreground">No suppliers in this plan yet.</p> : <>
        <p className="mb-3 text-sm text-muted-foreground">You have a supplier for {filled.length} of {services.length} {services.length === 1 ? 'service' : 'services'}.</p>
        <ul className="grid grid-cols-2 items-start gap-x-4 gap-y-6 lg:grid-cols-4">
          {filled.map(({ slug, name, best, others }, i) => {
            const photo = best!.supplier!.preview_photos[0]
            // An odd last picture fills its row on a phone.
            const wide = i === filled.length - 1 && i % 2 === 0
            return (
              <li key={slug} className={`group relative min-w-0 ${wide ? 'max-lg:col-span-2' : ''}`}>
                <div className={`relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-brand-subtle ${wide ? 'max-lg:aspect-[5/2]' : ''}`}>
                  {photo ? <FadeImage src={photo.url} srcSet={photo.srcset ?? undefined} sizes={IMAGE_SIZES.grid} alt="" loading="lazy" decoding="async" className="size-full object-cover group-hover:scale-[1.02]" />
                    : <ServiceIcon slug={slug} className="size-10 text-brand-strong" />}
                  <span className="absolute top-2 left-2 rounded-full bg-background px-2.5 py-0.5 text-xs font-semibold">{SUPPLIER_STATUS_LABEL[best!.status]}</span>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><ServiceIcon slug={slug} className="size-4 shrink-0" /><span className="min-w-0 truncate">{name}</span></p>
                <p className="font-semibold break-words"><Link href={`${base}/suppliers`} className="after:absolute after:inset-0 after:rounded-lg hover:underline">{best!.supplier!.name}</Link></p>
                {canEdit && <p className="text-xs text-muted-foreground">{inquiryLine(best!)}</p>}
                {others > 0 && <p className="text-xs text-muted-foreground">and {others} more to compare</p>}
              </li>
            )
          })}
          {open.length > 0 && (
            <li className={`col-span-2 min-w-0 ${rest}`}>
              <p className="mb-2 text-sm text-muted-foreground">Still open</p>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,12.5rem),1fr))] gap-2">
                {open.map(({ slug, name }) => {
                  const content = <><ServiceIcon slug={slug} className="size-5 shrink-0 text-brand-strong" /><span className="min-w-0 flex-1 break-words">{canEdit && <><span className="sr-only">Find a supplier:</span>{' '}</>}{name}</span></>
                  return <li key={slug}>{canEdit ? <Link href={`${base}/recommendations?service=${slug}`} className={OPEN_TILE}>{content}<PlusIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /></Link> : <p className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-4 py-2 text-sm font-semibold">{content}</p>}</li>
                })}
              </ul>
            </li>
          )}
        </ul>
      </>}
    </Block>
  )
}

function Suggested({ plan }: { plan: Plan }) {
  const { data, isPending } = useQuery({ queryKey: eventPlanKeys.recommendations(plan.id), queryFn: () => getPlanRecommendations(plan.id) })
  // The first suggestion of each service that is still open.
  const picks = (data?.data ?? []).flatMap((group) => group.suggestions.slice(0, 1).map((entry) => ({ ...entry, category: group.category })))
  if (!isPending && picks.length === 0) return null
  return (
    <Block title="Suggested suppliers" href={`/account/plans/${plan.id}/recommendations`} link="See all">
      {isPending ? <div role="status"><span className="sr-only">Loading suggestions…</span><SkeletonText lines={4} className="gap-2" /></div> : <>
        <ul className="grid gap-6">
          {picks.slice(0, 3).map(({ supplier, category, reasons }) => (
            <li key={category.slug}>
              <p className="mb-2 flex items-center gap-1.5 text-sm text-muted-foreground"><ServiceIcon slug={category.slug} className="size-4" />{category.name}</p>
              <SupplierLine supplier={supplier}>{reasons[0] && <p className="mt-2 text-sm">{reasons[0]}</p>}</SupplierLine>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">{ASK_FIRST}</p>
      </>}
    </Block>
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
    <section aria-labelledby="copied-heading" className="rounded-lg bg-brand-subtle p-4 sm:p-6">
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
  const { budget, guests } = plan
  const spent = canEdit && Number(budget.actual ?? 0) > 0
  const program = plan.run_sheet.some((entry) => entry.status !== 'done') ? plan.run_sheet.filter((entry) => entry.status !== 'done') : plan.run_sheet
  const about = [
    ['Theme', plan.theme], ['Style', plan.style], ['Setting', plan.setting && SETTING_LABEL[plan.setting]],
  ].filter((row): row is [string, string] => !!row[1])
  const taskList = (tasks: typeof open, late = false) => (
    <ul className="grid gap-3">
      {tasks.slice(0, ROWS).map((task) => (
        <li key={task.id} className="flex items-center gap-3">
          <IconTile className={late ? 'bg-destructive/10 text-destructive' : undefined}><ServiceIcon slug={task.supplier_category?.slug ?? 'event-coordinators'} /></IconTile>
          <div className="min-w-0"><p className="font-medium break-words">{task.title}</p><TaskMeta task={task} /></div>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="grid grid-cols-1 gap-8">
      {isFreshCopy && <CopiedPanel plan={plan} />}
      {canEdit && (
        <nav aria-label="Quick actions" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
          {ACTIONS.map(([tab, label, Icon]) => (
            <Link key={tab} href={`${base}/${tab}`} preserveScroll className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 hover:bg-muted"><Icon aria-hidden="true" className="size-5 text-brand-strong" />{label}</Link>
          ))}
        </nav>
      )}

      <div className="grid grid-cols-1 divide-y divide-border rounded-lg border border-border xl:grid-cols-[1fr_1.3fr_1.1fr] xl:divide-x xl:divide-y-0">
        <Block title="Progress" href={`${base}/checklist`} link="Checklist" className="min-w-0 p-4 sm:p-5"><Progress {...plan.progress} /></Block>
        <Block title="Budget" href={`${base}/budget`} link="Budget details" className="min-w-0 p-4 sm:p-5">
          <p className="mb-3 text-sm text-muted-foreground"><span className="text-2xl font-semibold text-foreground tabular-nums">{peso(spent ? budget.actual : budget.planned) ?? '₱0'}</span> {spent ? 'actual cost' : 'planned'}{plan.budget_total !== null && ` of ${peso(plan.budget_total)}`}</p>
          <PartsBar parts={budgetParts(plan, canEdit).filter((part) => part.value > 0)} />
          {budget.is_overspent ? <p className="mt-2 text-sm font-semibold text-destructive">Actual costs are over your budget.</p> : budget.is_overplanned && <p className="mt-2 text-sm font-semibold text-destructive">You planned more than your budget.</p>}
        </Block>
        <Block title="Guests" href={`${base}/guests`} link="Guest list" className="min-w-0 p-4 sm:p-5">
          {guests.rows === 0 ? <p className="flex items-center gap-3 text-sm text-muted-foreground"><IconTile><UsersIcon /></IconTile>No guest list yet.</p> : <>
            <p className="mb-3 text-sm text-muted-foreground"><span className="text-2xl font-semibold text-foreground tabular-nums">{guests.attending.toLocaleString('en-PH')}</span> coming, of {guests.seats.toLocaleString('en-PH')} on the list</p>
            <PartsBar parts={guestParts(guests).filter((part) => part.value > 0)} />
          </>}
        </Block>
      </div>

      <ServiceBoard plan={plan} base={base} canEdit={canEdit} />

      <div className="grid grid-cols-1 items-start gap-8 border-t border-border pt-6 lg:grid-cols-2 lg:gap-12">
        <div className="grid grid-cols-1 gap-8">
          {overdue.length > 0 && <Block title={`Overdue (${overdue.length})`} href={`${base}/checklist`} link="Open checklist">{taskList(overdue, true)}</Block>}
          <Block title="Next tasks" href={`${base}/checklist`} link="Open checklist">{next.length > 0 ? taskList(next) : <p className="text-sm text-muted-foreground">Nothing left to do.</p>}</Block>
          <Block title="Recent activity">
            {plan.activities.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
              <ul className="grid gap-3 text-sm">
                {plan.activities.slice(0, ROWS).map((entry, i) => <li key={i} className="flex items-start gap-3"><Initials name={entry.by ?? '?'} className="size-8 text-xs" /><div className="min-w-0"><p className="break-words">{activityText(entry)}</p><p className="text-xs text-muted-foreground">{planTime(entry.at)}</p></div></li>)}
              </ul>
            )}
          </Block>
        </div>
        <div className="grid grid-cols-1 gap-8">
          {(about.length > 0 || plan.colors.length > 0) && (
            <Block title="Your event" href={canEdit ? `${base}/settings` : undefined} link="Change">
              {plan.colors.length > 0 && <ColorSwatches colors={plan.colors} />}
              {about.length > 0 && <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">{about.map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold break-words">{value}</dd></div>)}</dl>}
            </Block>
          )}
          <Block title="Event day" href={`${base}/event-day`} link="Open event day">
            {program.length === 0 ? <p className="flex items-center gap-3 text-sm text-muted-foreground"><IconTile><ClockIcon /></IconTile>No program yet.</p> : (
              <Rail rows={program.slice(0, ROWS).map((entry) => ({ key: entry.id, when: clock(entry.starts_at), title: entry.title }))} />
            )}
          </Block>
          <Suggested plan={plan} />
        </div>
      </div>
      {plan.description && <section aria-labelledby="about-heading" className="max-w-prose"><h2 id="about-heading" className="text-lg font-semibold">About this event</h2><p className="mt-1 break-words whitespace-pre-line">{plan.description}</p></section>}
      {plan.source && (
        <p className="text-sm text-muted-foreground">
          Started from {plan.source.slug ? <Link href={`/event-plans/${plan.source.slug}`} className="inline-flex min-h-6 items-center font-semibold underline">{plan.source.title ?? 'a shared plan'}</Link> : <span className="font-semibold">{plan.source.title ?? 'a shared plan'}</span>}
          {plan.source.creator_name && <> by {plan.source.creator_name}</>}.
        </p>
      )}
    </div>
  )
}

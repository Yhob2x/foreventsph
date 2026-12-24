import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { Fragment, useEffect, useRef, useState, type ComponentType } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { BudgetTab } from '@/components/planner/budget-tab'
import { ChangeStatus } from '@/components/planner/change-status'
import { ChecklistTab } from '@/components/planner/checklist-tab'
import { DocumentsTab } from '@/components/planner/documents-tab'
import { EventDayTab } from '@/components/planner/event-day-tab'
import { GuestsTab } from '@/components/planner/guests-tab'
import { InspirationTab } from '@/components/planner/inspiration-tab'
import { OverviewTab } from '@/components/planner/overview-tab'
import { PeopleTab } from '@/components/planner/people-tab'
import { countdown, planDate, PUBLICATION_LABEL, ROLE_LABEL } from '@/components/planner/plan-text'
import { ProposalsTab } from '@/components/planner/proposals-tab'
import { PublishTab } from '@/components/planner/publish-tab'
import { RecommendationsTab } from '@/components/planner/recommendations-tab'
import { SettingsTab } from '@/components/planner/settings-tab'
import { SuppliersTab } from '@/components/planner/suppliers-tab'
import type { PlanTabProps } from '@/components/planner/tab-header'
import { TimelineTab } from '@/components/planner/timeline-tab'
import { usePlanChange } from '@/components/planner/use-plan-change'
import { ProfileNav } from '@/components/profile/profile-layout'
import { Loading, SkeletonCards, SkeletonText } from '@/components/skeletons'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { usePageUrl } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { eventPlanKeys, getPlan, type Plan } from '@/lib/event-plans'
import { cn } from '@/lib/utils'

const TABS: { key: string; label: string; group?: string; who?: 'editor' | 'owner'; view?: ComponentType<PlanTabProps> }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'checklist', label: 'Checklist', group: 'Plan', view: ChecklistTab },
  { key: 'timeline', label: 'Timeline', view: TimelineTab },
  { key: 'event-day', label: 'Event day', view: EventDayTab },
  { key: 'budget', label: 'Budget', view: BudgetTab },
  { key: 'guests', label: 'Guests', view: GuestsTab },
  { key: 'documents', label: 'Documents', who: 'editor', view: DocumentsTab },
  { key: 'suppliers', label: 'Suppliers', group: 'Suppliers', view: SuppliersTab },
  { key: 'proposals', label: 'Proposals', who: 'editor', view: ProposalsTab },
  { key: 'recommendations', label: 'Suggestions', view: RecommendationsTab },
  { key: 'inspiration', label: 'Inspiration', group: 'Ideas', view: InspirationTab },
  { key: 'people', label: 'People', group: 'This plan', view: PeopleTab },
  { key: 'publish', label: 'Share', who: 'owner', view: PublishTab },
  { key: 'settings', label: 'Settings', who: 'editor', view: SettingsTab },
]

/** A row of tabs that scrolls sideways on phones, a grouped side menu on desktop. */
const sectionClass = (active: boolean) => cn(
  'inline-flex min-h-11 shrink-0 items-center border-b-2 text-base font-semibold whitespace-nowrap lg:rounded-md lg:border-b-0 lg:px-3 lg:text-sm',
  active ? 'border-foreground text-foreground lg:bg-brand-subtle lg:text-brand-strong' : 'border-transparent text-muted-foreground hover:text-foreground lg:hover:bg-muted',
)

/** One event plan (WP-6.1). Every tab reads the same query, and every change answers with the whole plan. */
export function AccountPlanPage({ id, tab, contactConsent }: { id: string; tab: string; contactConsent?: string | null }) {
  const { data: me } = useMe()
  const query = useQuery({ queryKey: eventPlanKeys.plan(id), queryFn: () => getPlan(id), enabled: !!me })
  const label = TABS.find((entry) => entry.key === tab)?.label ?? 'Overview'
  usePageTitle(query.data ? (tab === 'overview' ? query.data.title : `${label} · ${query.data.title}`) : 'Event plan')

  if (!me) return <MeStatus title="Event plan" />
  const failed = query.isError ? toApiError(query.error) : null
  // Also for a plan shown before: the person was removed, or its owner deleted it.
  if (failed && (failed.status === 404 || !query.data)) {
    return (
      <section className="mx-auto w-full max-w-4xl px-4 py-16">
        <h1 className="text-2xl font-semibold">{failed.status === 404 ? 'Plan not found' : 'This plan could not load'}</h1>
        {failed.status === 404 ? <p className="mt-2 text-muted-foreground">It was deleted, or you do not have access to it. Check that you use the right account.</p> : <div className="mt-4 max-w-xl"><FormAlert error={failed} onRetry={() => void query.refetch()} /></div>}
        <Link href="/account/plans" className="mt-4 inline-flex min-h-11 items-center underline">Back to my plans</Link>
      </section>
    )
  }
  if (!query.data) {
    return (
      <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:py-10">
        <Loading label="Loading your plan…"><div className="skeleton h-9 w-3/5 max-w-md rounded" /><SkeletonText className="mt-2 max-w-xs" /><div className="skeleton mt-6 h-11 w-full rounded" /></Loading>
        <div className="mt-8"><SkeletonCards label="Loading…" count={6} action={false} className="lg:grid-cols-3" /></div>
      </section>
    )
  }
  return <PlanView key={id} plan={query.data} tab={tab} contactConsent={contactConsent} />
}

function PlanView({ plan, tab, contactConsent }: { plan: Plan; tab: string; contactConsent?: string | null }) {
  const change = usePlanChange(plan.id)
  const canEdit = plan.role !== 'viewer'
  const { searchParams } = usePageUrl()
  const tabs = TABS.filter((entry) => !entry.who || plan.role === 'owner' || (entry.who === 'editor' && canEdit))
  const active = tabs.find((entry) => entry.key === tab)
  const View = active?.view
  const content = useRef<HTMLDivElement>(null)
  const [first] = useState(plan)
  // A deleted item takes its Edit button along: keep the keyboard inside the tab instead of at the top of the page.
  useEffect(() => {
    if (plan === first) return
    const rescue = () => { if (document.activeElement === document.body) content.current?.focus({ preventScroll: true }) }
    // Again after a closing dialog has given the focus back to a button that is gone.
    const timers = [setTimeout(rescue, 0), setTimeout(rescue, 300)]
    return () => timers.forEach(clearTimeout)
  }, [plan, first])

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <Link href="/account/plans" className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:underline">My plans</Link>
      <h1 className="text-3xl font-semibold tracking-tight break-words">{plan.title}</h1>
      <p className="mt-1 text-muted-foreground">
        {[plan.event_type.name, plan.event_date ? `${planDate(plan.event_date, 'long')} (${countdown(plan.days_left).toLowerCase()})` : 'No date yet', plan.location?.name, plan.guest_count && `${plan.guest_count.toLocaleString('en-PH')} guests`].filter(Boolean).join(' · ')}
      </p>
      <p className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
        <span className="rounded-full bg-muted px-2.5 py-1">{plan.role === 'owner' ? 'Your plan' : `${ROLE_LABEL[plan.role]}${plan.owner_name ? ` · ${plan.owner_name}'s plan` : ''}`}</span>
        <span className="rounded-full bg-muted px-2.5 py-1">{PUBLICATION_LABEL[plan.publication.state]}</span>
      </p>
      <div className="mt-6 lg:mt-8 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:items-start lg:gap-10">
        <ProfileNav label="Plan sections" className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:flex-col lg:gap-0.5 lg:overflow-x-visible lg:overflow-y-auto lg:border-b-0">
          {tabs.map((entry) => (
            <Fragment key={entry.key}>
            {entry.group && <span className="hidden px-3 pt-4 pb-1 text-xs font-semibold text-muted-foreground lg:block">{entry.group}</span>}
            <Link href={`/account/plans/${plan.id}${entry.key === 'overview' ? '' : `/${entry.key}`}`} preserveState preserveScroll aria-current={entry.key === tab ? 'page' : undefined} className={sectionClass(entry.key === tab)}>{entry.label}</Link>
            </Fragment>
          ))}
        </ProfileNav>
      <div ref={content} tabIndex={-1} className="mt-8 min-w-0 outline-none lg:mt-0">
        {View ? <View plan={plan} canEdit={canEdit} change={change} contactConsent={contactConsent} />
          : active ? <OverviewTab plan={plan} canEdit={canEdit} change={change} isFreshCopy={searchParams.get('copied') === '1' && plan.source !== null} />
            : <p>Only {tab === 'publish' ? 'the owner' : 'people who can edit this plan'} can open this page. <Link href={`/account/plans/${plan.id}`} className="inline-flex min-h-11 items-center underline">Go to the overview</Link></p>}
      </div>
      </div>
      <ChangeStatus change={change} />
    </section>
  )
}

export default AccountPlanPage

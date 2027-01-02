import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CalendarDaysIcon, MapPinIcon, PlusIcon } from 'dafyn'
import { useState } from 'react'
import { EmptyState } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { CalendarPage, EventIcon, PlanCover } from '@/components/event-plans/plan-cover'
import { countdown, planDate, PUBLICATION_LABEL, ROLE_LABEL } from '@/components/planner/plan-text'
import { Progress } from '@/components/planner/tab-header'
import { AccountLayout } from '@/components/public/account-layout'
import { tabBarClass, tabClass } from '@/components/profile/tab-class'
import { SkeletonCards, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { eventPlanKeys, listMyPlans, type PlanCard as Card } from '@/lib/event-plans'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'

const grid = 'sm:grid-cols-2 xl:grid-cols-3'

function PlanCard({ plan }: { plan: Card }) {
  const [days, ...unit] = countdown(plan.days_left).split(' ')
  return (
    <li className="relative flex min-w-0 flex-col overflow-hidden rounded-lg border border-border transition-colors duration-150 hover:border-foreground/30">
      <PlanCover photo={plan.cover} colors={plan.colors} eventType={plan.event_type.slug} sizes={IMAGE_SIZES.profile} className="h-44" />
      <div className="flex flex-1 flex-col px-5 pb-5">
      <div className="flex min-h-10 items-end justify-between gap-3">
        <CalendarPage date={plan.event_date} eventType={plan.event_type.slug} small className="relative -mt-10 ring-4 ring-background" />
        {plan.event_date && <p className="pt-2 text-sm text-muted-foreground"><span className="text-2xl font-bold text-foreground tabular-nums">{days}</span> {unit.join(' ')}</p>}
      </div>
      <h2 className="mt-3 text-lg font-semibold break-words">
        {/* The link covers the card; its name stays the plan's title. */}
        <Link href={`/account/plans/${plan.id}`} className="after:absolute after:inset-0 after:rounded-lg hover:underline">{plan.title}</Link>
      </h2>
      <ul className="mt-1.5 mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <li className="inline-flex items-center gap-1.5"><EventIcon type={plan.event_type.slug} className="size-4 shrink-0" />{plan.event_type.name}</li>
        <li className="inline-flex items-center gap-1.5"><CalendarDaysIcon aria-hidden="true" className="size-4 shrink-0" />{plan.event_date ? planDate(plan.event_date) : 'No date yet'}</li>
        {plan.location && <li className="inline-flex items-center gap-1.5"><MapPinIcon aria-hidden="true" className="size-4 shrink-0" />{plan.location.name}</li>}
      </ul>
      {plan.role !== 'owner' && plan.organizer_name && plan.next_task && <p className="mb-4 text-sm"><span className="text-muted-foreground">Next:</span> <span className="break-words">{plan.next_task.title}</span>, {planDate(plan.next_task.due_date)}</p>}
      <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-4">
        <Progress {...plan.progress} />
        <div className="text-right text-xs text-muted-foreground">
          {plan.role !== 'owner' && <p><span className="font-semibold text-foreground">{ROLE_LABEL[plan.role]}</span>{plan.owner_name && `, ${plan.owner_name}’s plan`}</p>}
          {plan.role === 'owner' && plan.organizer_name && <p>Organized by {plan.organizer_name}</p>}
          {plan.publication.state !== 'private' && <p>{PUBLICATION_LABEL[plan.publication.state]}</p>}
          {plan.cover && <p>Photo by {plan.cover.supplier.name}</p>}
        </div>
      </div>
      </div>
    </li>
  )
}

/** The person's own event plans and the ones they were invited to (WP-6.1). */
export function AccountPlansPage() {
  usePageTitle('My plans')
  const { data: me, isPending } = useMe()
  const [params, setParams] = useSearchParams()
  const clients = params.get('view') === 'clients'
  const [page, setPage] = useState(1)
  const plans = useQuery({ queryKey: eventPlanKeys.list(page, clients), queryFn: () => listMyPlans(page, clients), enabled: !!me, placeholderData: keepPreviousData })

  if (!me && !isPending) return <MeStatus title="My plans" />
  const result = plans.data
  const canCreate = !!me?.roles.includes('customer')
  // The list also holds other people's plans, so the limit is only certain when every plan is on this page.
  const isFull = !!result && !clients && result.meta.last_page === 1 && result.data.filter((plan) => plan.role === 'owner').length >= result.meta.max

  return (
    <AccountLayout current="/account/plans">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My plans</h1>
          <p className="mt-2 text-muted-foreground">Checklist, budget, suppliers and dates for your event. Private until you share it.</p>
        </div>
        {canCreate && !isFull && (clients || !!result?.data.length) && <Button asChild size="lg"><Link href="/account/plans/new"><PlusIcon aria-hidden="true" /> New plan</Link></Button>}
      </div>
      {isFull && <p className="mt-4 rounded-lg bg-muted p-4 text-sm">You have {result.meta.max} plans, the most one account can have. Delete one you no longer need to start another.</p>}
      {me && !canCreate && <CustomerAccessNote me={me} returnTo="/account/plans" subject="Event plans" />}
      {!!result && (result.meta.clients > 0 || clients) && (
        // Two views of one list, so links rather than tabs with panels.
        <nav aria-label="Which plans" className={`mt-6 ${tabBarClass}`}>
          {[false, true].map((view) => (
            <button key={String(view)} type="button" aria-current={view === clients ? 'page' : undefined} className={tabClass(view === clients)} onClick={() => { setPage(1); setParams(view ? { view: 'clients' } : {}) }}>
              {view ? `Client events (${result.meta.clients})` : 'All plans'}
            </button>
          ))}
        </nav>
      )}
      {plans.isError && !result ? (
        <div className="mt-8"><FormAlert error={toApiError(plans.error)} onRetry={() => void plans.refetch()} /></div>
      ) : !result ? (
        <div className="mt-8"><SkeletonCards label="Loading your plans…" className={grid} /></div>
      ) : result.data.length === 0 ? (
        <div className="mt-8">
          <EmptyState action={canCreate && !clients && (
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild className="h-11 px-6"><Link href="/account/plans/new">Start a plan</Link></Button>
              <Button asChild variant="outline" className="h-11 px-6"><Link href="/event-plans">See plans other people shared</Link></Button>
            </div>
          )}>
            {clients ? 'No client events yet. They show here when a customer starts an event with your full package.' : canCreate ? 'You have no plans yet.' : 'Plans that someone invites you to show here.'}
          </EmptyState>
        </div>
      ) : <>
        <Updating busy={plans.isPlaceholderData}><ul className={`mt-8 grid grid-cols-1 gap-6 ${grid}`}>{result.data.map((plan) => <PlanCard key={plan.id} plan={plan} />)}</ul></Updating>
        {result.meta.last_page > 1 && (
          <nav aria-label="Plan pages" className="mt-6 flex items-center justify-between gap-4">
            <Button variant="outline" className="h-11 px-5" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span>
            <Button variant="outline" className="h-11 px-5" disabled={page >= result.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
          </nav>
        )}
      </>}
    </AccountLayout>
  )
}

export default AccountPlansPage

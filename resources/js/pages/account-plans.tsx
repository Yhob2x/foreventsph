import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { countdown, planDate, PUBLICATION_LABEL, ROLE_LABEL } from '@/components/planner/plan-text'
import { Progress } from '@/components/planner/tab-header'
import { SkeletonCards, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { eventPlanKeys, listMyPlans, type PlanSummary } from '@/lib/event-plans'

const grid = 'sm:grid-cols-2 lg:grid-cols-3'

function PlanCard({ plan }: { plan: PlanSummary }) {
  return (
    <li className="relative flex min-w-0 flex-col rounded-lg border border-border p-5 transition-colors duration-150 hover:border-foreground/30">
      <p className="flex flex-wrap gap-2 text-xs font-semibold">
        <span className="rounded-full bg-muted px-2.5 py-1">{plan.role === 'owner' ? 'Your plan' : ROLE_LABEL[plan.role]}</span>
        {plan.publication.state !== 'private' && <span className="rounded-full bg-muted px-2.5 py-1">{PUBLICATION_LABEL[plan.publication.state]}</span>}
      </p>
      <h2 className="mt-3 text-lg font-semibold break-words">
        {/* The link covers the card; its name stays the plan's title. */}
        <Link href={`/account/plans/${plan.id}`} className="after:absolute after:inset-0 after:rounded-lg hover:underline">{plan.title}</Link>
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{[plan.event_type.name, plan.location?.name].filter(Boolean).join(' · ')}</p>
      <p className="mt-1 mb-4 text-sm">{plan.event_date ? `${planDate(plan.event_date)} · ${countdown(plan.days_left)}` : 'No date yet'}</p>
      <div className="mt-auto"><Progress {...plan.progress} /></div>
      {plan.role !== 'owner' && plan.owner_name && <p className="mt-3 text-xs text-muted-foreground">Owned by {plan.owner_name}</p>}
    </li>
  )
}

/** The person's own event plans and the ones they were invited to (WP-6.1). */
export function AccountPlansPage() {
  usePageTitle('My plans')
  const { data: me } = useMe()
  const [page, setPage] = useState(1)
  const plans = useQuery({ queryKey: eventPlanKeys.list(page), queryFn: () => listMyPlans(page), enabled: !!me, placeholderData: keepPreviousData })

  if (!me) return <MeStatus title="My plans" loading={<SkeletonCards label="Loading your plans…" className={grid} />} />
  const result = plans.data
  const canCreate = me.roles.includes('customer')
  // The list also holds other people's plans, so the limit is only certain when every plan is on this page.
  const isFull = !!result && result.meta.last_page === 1 && result.data.filter((plan) => plan.role === 'owner').length >= result.meta.max

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My plans</h1>
          <p className="mt-2 text-muted-foreground">Checklist, budget, suppliers and dates for your event. Private until you share it.</p>
        </div>
        {canCreate && !isFull && <Button asChild size="lg"><Link href="/account/plans/new">New plan</Link></Button>}
      </div>
      {isFull && <p className="mt-4 rounded-lg bg-muted p-4 text-sm">You have {result.meta.max} plans, the most one account can have. Delete one you no longer need to start another.</p>}
      {!canCreate && <CustomerAccessNote me={me} returnTo="/account/plans" subject="Event plans" />}
      {plans.isError && !result ? (
        <div className="mt-8"><FormAlert error={toApiError(plans.error)} onRetry={() => void plans.refetch()} /></div>
      ) : !result ? (
        <div className="mt-8"><SkeletonCards label="Loading your plans…" className={grid} /></div>
      ) : result.data.length === 0 ? (
        <div className="mt-8 rounded-lg bg-muted p-8 text-center">
          <p>{canCreate ? 'You have no plans yet.' : 'Plans that someone invites you to show here.'}</p>
          {canCreate && (
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Button asChild className="h-11 px-6"><Link href="/account/plans/new">Start a plan</Link></Button>
              <Button asChild variant="outline" className="h-11 px-6"><Link href="/event-plans">See plans other people shared</Link></Button>
            </div>
          )}
        </div>
      ) : <>
        <Updating busy={plans.isPlaceholderData}><ul className={`mt-8 grid grid-cols-1 gap-4 ${grid}`}>{result.data.map((plan) => <PlanCard key={plan.id} plan={plan} />)}</ul></Updating>
        {result.meta.last_page > 1 && (
          <nav aria-label="Plan pages" className="mt-6 flex items-center justify-between gap-4">
            <Button variant="outline" className="h-11 px-5" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span>
            <Button variant="outline" className="h-11 px-5" disabled={page >= result.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
          </nav>
        )}
      </>}
    </section>
  )
}

export default AccountPlansPage

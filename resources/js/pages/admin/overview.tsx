import { useIsFetching, useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { CheckCircleIcon, ChevronRightIcon } from 'dafyn'
import { useEffect, useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { StatTile } from '@/components/admin/stat-tile'
import { SystemAttention } from '@/components/admin/system-attention'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonRows, SkeletonStats } from '@/components/skeletons'
import { useAdminQueues } from '@/hooks/use-admin-queues'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { percent } from '@/lib/admin/format'
import { adminKpisKey, getKpis } from '@/lib/admin/kpis-api'
import { toApiError } from '@/lib/api'
import { canOpen } from '@/lib/auth/roles'

const QUEUES = [
  { to: '/admin/verifications', title: 'Verification review', text: 'Check the evidence suppliers send that their business is real.' },
  { to: '/admin/publication-review', title: 'Publication review', text: 'Review profiles and photos before they appear publicly.' },
  { to: '/admin/reports', title: 'Reports', text: 'Photos and profiles visitors reported for review.' },
  { to: '/admin/review-requests', title: 'Review requests', text: 'Suppliers who ask you to look at a decision again.' },
  { to: '/admin/event-requests', title: 'Event requests', text: 'Follow up with customers, by hand when nothing matched.' },
  { to: '/admin/event-plans', title: 'Event plans', text: 'Plans people share. Check new ones, and hide what should not be there.' },
  { to: '/admin/payments', title: 'Payments', text: 'Confirm or reject the plan payments suppliers sent.' },
  { to: '/admin/support', title: 'Customer support', text: 'Answer support tickets from customers and suppliers, and questions from visitors.' },
]
const SECTIONS = [
  { to: '/admin/best-of', title: 'Best of foreventsPh', text: 'The photos picked for the Home page.' },
  { to: '/admin/best-of-month', title: 'Best of the month', text: 'Check and publish the monthly photo ranking.' },
  { to: '/admin/rankings', title: 'Rankings review', text: 'Unusual activity, and businesses left out of the rankings.' },
  { to: '/admin/messages', title: 'Message suppliers', text: 'Email a notice to all suppliers, a category, an area or one supplier.' },
  { to: '/admin/guides', title: 'Guides', text: 'Write and publish help for planning an event.' },
  { to: '/admin/content', title: 'Content Studio', text: 'Social media posts made from recorded data.' },
  { to: '/admin/promo-templates', title: 'Promo templates', text: 'The designs suppliers start from in Promo Studio.' },
  { to: '/admin/payments', title: 'Payments and subscriptions', text: 'Past payments, refunds and current plans of businesses.' },
  { to: '/admin/plans', title: 'Plans', text: 'Prices, limits and payment instructions.' },
  { to: '/admin/featured', title: 'Featured (paid)', text: 'Labeled places above the search results.' },
  { to: '/admin/users', title: 'Users', text: 'Find an account, or suspend and reinstate it.' },
  { to: '/admin/taxonomy/categories', title: 'Categories', text: 'The supplier categories customers browse.' },
  { to: '/admin/taxonomy/event-types', title: 'Event types', text: 'Weddings, birthdays and other occasions suppliers serve.' },
  { to: '/admin/taxonomy/locations', title: 'Locations', text: 'Turn on places as foreventsPh expands across Negros.' },
  { to: '/admin/search-words', title: 'Search words', text: 'Teach the search local words, short forms and misspellings.' },
  { to: '/admin/kpis', title: 'KPI report', text: 'Supply, demand and discovery from recorded data.' },
  { to: '/admin/market', title: 'Market report', text: 'Where demand grows, and which services or towns need businesses.' },
  { to: '/admin/search', title: 'Search report', text: 'What customers look for, and what they do not find.' },
  { to: '/admin/event-plan-analytics', title: 'Event planner report', text: 'Plans made, shared and copied, and how suppliers are suggested.' },
  { to: '/admin/audit-logs', title: 'Audit logs', text: 'Who did what, when and why.' },
]

/** Recorded figures of the last 30 days, from the KPI report. */
function Figures() {
  const query = useQuery({ queryKey: [...adminKpisKey, 30], queryFn: () => getKpis(30), staleTime: 60_000 })
  return (
    <section aria-labelledby="figures-heading" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="figures-heading" className="text-lg font-semibold">Last 30 days</h2>
        <Link href="/admin/kpis" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">Open the KPI report</Link>
      </div>
      {query.isPending && <Loading label="Loading the figures…"><SkeletonStats count={4} /></Loading>}
      {query.isError && !query.data && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Published suppliers" value={query.data.supply.published} detail="Now" />
          <StatTile label="Verified share" value={percent(query.data.supply.verified_share.value)} detail="Of the published suppliers" />
          <StatTile label="Inquiries" value={query.data.demand.inquiries} detail="Spam excluded" />
          <StatTile label="Event requests" value={query.data.demand.event_requests} detail="Sent by customers" />
        </dl>
      )}
    </section>
  )
}

/** Admin overview (WP-1.3): what waits for a decision first, then recorded figures, then everything else. */
export function AdminOverviewPage() {
  usePageTitle('Admin')
  const counts = useAdminQueues()
  // The queues show together, so they do not jump into place one by one; after two seconds a slow one does not hold back the rest.
  const [patient, setPatient] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setPatient(false), 2000)
    return () => clearTimeout(timer)
  }, [])
  // First loads only, so a refresh in the background does not hide the queues.
  const fetching = useIsFetching({ predicate: ({ state, queryKey }) => state.data === undefined && queryKey[0] === 'admin' && queryKey[1] !== adminKpisKey[1] }) > 0
  const loading = patient && fetching
  const { data: me } = useMe()
  const waiting = QUEUES.filter((queue) => counts[queue.to])
  const rest = QUEUES.filter((queue) => !counts[queue.to])

  return (
    <AdminPage title="Overview" intro="What is waiting for a decision, and where to manage the rest.">
      <SystemAttention />
      <section aria-labelledby="queues-heading" className="grid grid-cols-1 gap-3">
        <h2 id="queues-heading" className="text-lg font-semibold">Waiting for you</h2>
        {loading ? <SkeletonRows label="Loading the queues…" rows={QUEUES.length} /> : (
          <>
            {waiting.length > 0 && (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {waiting.map((queue) => (
                  <li key={queue.to}>
                    {/* Event plans go live first, so its page opens on the published ones. */}
                    <Link href={queue.to === '/admin/event-plans' ? `${queue.to}?status=pending` : queue.to} className="flex h-full items-start gap-4 rounded-lg border border-border p-5 transition-colors hover:bg-accent/50">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{queue.title}</span>
                        <span className="mt-1 block text-brand-strong"><span className="text-3xl font-semibold tabular-nums">{counts[queue.to]!.toLocaleString('en-PH')}</span> <span className="text-sm font-semibold">waiting</span></span>
                        <span className="mt-1 block text-sm text-muted-foreground">{queue.text}</span>
                      </span>
                      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 self-center text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {waiting.length === 0 && rest.every((queue) => counts[queue.to] === 0) && (
              <p className="flex items-center gap-2 text-sm"><CheckCircleIcon aria-hidden="true" className="size-5 shrink-0 text-success" />All done. No queue has anything for you to decide.</p>
            )}
            {rest.length > 0 && (
              <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
                {rest.map((queue) => (
                  <li key={queue.to} className="border-t border-border">
                    <Link href={queue.to} className="flex min-h-11 items-center justify-between gap-4 py-2 text-sm hover:text-brand-strong">
                      <span className="font-medium">{queue.title}</span>
                      <span className="shrink-0 text-muted-foreground">{counts[queue.to] === 0 ? 'Nothing waiting' : fetching ? 'Loading…' : 'Count not available'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      {me?.permissions.includes('analytics.platform') && <Figures />}
      {/* From `lg` the sidebar lists the same pages. */}
      <section aria-labelledby="manage-heading" className="grid gap-3 lg:hidden">
        <h2 id="manage-heading" className="text-lg font-semibold">Manage</h2>
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {SECTIONS.filter((section) => canOpen(me, section.to)).map((section) => (
            <li key={section.to}>
              <Link href={section.to} className="flex min-h-14 items-center gap-4 px-5 py-3 -outline-offset-2 transition-colors hover:bg-accent/50">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{section.title}</span>
                  <span className="block text-sm text-muted-foreground">{section.text}</span>
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </AdminPage>
  )
}

export default AdminOverviewPage

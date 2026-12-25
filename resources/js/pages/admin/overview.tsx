import { useIsFetching } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { ChevronRightIcon } from 'dafyn'
import { AdminPage } from '@/components/admin/admin-page'
import { useAdminQueues } from '@/hooks/use-admin-queues'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { canOpen } from '@/lib/auth/roles'

const QUEUES = [
  { to: '/admin/verifications', title: 'Verification review', text: 'Check the evidence suppliers send that their business is real.' },
  { to: '/admin/publication-review', title: 'Publication review', text: 'Review profiles and photos before they appear publicly.' },
  { to: '/admin/reports', title: 'Reports', text: 'Photos and profiles visitors reported for review.' },
  { to: '/admin/review-requests', title: 'Review requests', text: 'Suppliers who ask you to look at a decision again.' },
  { to: '/admin/event-requests', title: 'Event requests', text: 'Follow up with customers, by hand when nothing matched.' },
  { to: '/admin/event-plans', title: 'Event plans', text: 'Plans people share. Check new ones, and hide what should not be there.' },
  { to: '/admin/payments', title: 'Payments', text: 'Confirm or reject the plan payments suppliers sent.' },
]
const SECTIONS = [
  { to: '/admin/best-of', title: 'Best of foreventsPh', text: 'The photos picked for the Home page.' },
  { to: '/admin/best-of-month', title: 'Best of the month', text: 'Check and publish the monthly photo ranking.' },
  { to: '/admin/rankings', title: 'Rankings review', text: 'Unusual activity, and businesses left out of the rankings.' },
  { to: '/admin/messages', title: 'Message suppliers', text: 'Email a notice to all suppliers, a category, an area or one supplier.' },
  { to: '/admin/promo-templates', title: 'Promo templates', text: 'The designs suppliers start from in Promo Studio.' },
  { to: '/admin/payments', title: 'Payments and subscriptions', text: 'Past payments, refunds and current plans of businesses.' },
  { to: '/admin/plans', title: 'Plans', text: 'Prices, limits and payment instructions.' },
  { to: '/admin/featured', title: 'Featured', text: 'Labeled places above the search results.' },
  { to: '/admin/users', title: 'Users', text: 'Find an account, or suspend and reinstate it.' },
  { to: '/admin/taxonomy/categories', title: 'Categories', text: 'The supplier categories customers browse.' },
  { to: '/admin/taxonomy/event-types', title: 'Event types', text: 'Weddings, birthdays and other occasions suppliers serve.' },
  { to: '/admin/taxonomy/locations', title: 'Locations', text: 'Turn on places as foreventsPh expands across Negros.' },
  { to: '/admin/kpis', title: 'KPI report', text: 'Supply, demand and discovery from recorded data.' },
  { to: '/admin/event-plan-analytics', title: 'Event planner report', text: 'Plans made, shared and copied, and how suppliers are suggested.' },
  { to: '/admin/audit-logs', title: 'Audit logs', text: 'Who did what, when and why.' },
]

/** Admin overview (WP-1.3): what waits for a decision first, then everything else. */
export function AdminOverviewPage() {
  usePageTitle('Admin')
  const counts = useAdminQueues()
  const loading = useIsFetching() > 0
  const { data: me } = useMe()

  return (
    <AdminPage title="Overview" intro="What is waiting for a decision, and where to manage the rest.">
      <section aria-labelledby="queues-heading" className="grid gap-3">
        <h2 id="queues-heading" className="text-lg font-semibold">Review queues</h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {QUEUES.map((queue) => {
            const count = counts[queue.to]
            return (
              <li key={queue.to}>
                <Link href={queue.to} className="flex h-full flex-col rounded-lg border border-border p-5 transition-colors hover:bg-accent/50">
                  <span className="font-semibold">{queue.title}</span>
                  {/* The line keeps its height while the count loads, or when it is not available. */}
                  <span className="mt-2 flex min-h-9 items-baseline gap-2">
                    {count === undefined ? loading && <span className="skeleton h-7 w-12 self-center rounded" /> : (count > 0
                      ? <><span className="text-3xl font-semibold tabular-nums">{count.toLocaleString('en-PH')}</span> <span className="text-sm text-muted-foreground">waiting</span></>
                      : <span className="text-sm text-foreground">Nothing waiting</span>)}
                  </span>
                  <span className="mt-2 text-sm text-muted-foreground">{queue.text}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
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

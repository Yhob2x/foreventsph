import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { usePageTitle } from '@/hooks/use-page-title'
import { adminReportsKey, listReports } from '@/lib/admin/reports-api'

const SECTIONS = [
  { to: '/admin/verifications', title: 'Verification review', text: 'Check the evidence suppliers send that their business is real.' },
  { to: '/admin/publication-review', title: 'Publication review', text: 'Review profiles and photos before they appear publicly.' },
  { to: '/admin/reports', title: 'Reports', text: 'Photos and profiles visitors reported for review.' },
  { to: '/admin/messages', title: 'Message suppliers', text: 'Email a notice to all suppliers, a category, an area or one supplier.' },
  { to: '/admin/taxonomy/categories', title: 'Categories', text: 'The supplier categories customers browse.' },
  { to: '/admin/taxonomy/event-types', title: 'Event types', text: 'Weddings, birthdays and other occasions suppliers serve.' },
  { to: '/admin/taxonomy/locations', title: 'Locations', text: 'Turn on places as foreventsPh expands across Negros.' },
]

/** Admin overview (WP-1.3): review queues and taxonomy. */
export function AdminOverviewPage() {
  usePageTitle('Admin')
  // Same query key as the Reports page's first Open page, so the count is shared.
  const openReports = useQuery({ queryKey: [...adminReportsKey, 'open', 1], queryFn: () => listReports('open', 1) })
  const openCount = openReports.data?.meta.total

  return (
    <div className="px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {SECTIONS.map((section) => (
          <li key={section.to}>
            <Link href={section.to} className="block h-full rounded-lg border border-border p-5 hover:bg-muted">
              <span className="font-medium">{section.title}</span>
              {section.to === '/admin/reports' && openCount !== undefined && <span className="ml-2 text-sm text-muted-foreground">{openCount} open</span>}
              <span className="mt-1 block text-sm text-muted-foreground">{section.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default AdminOverviewPage

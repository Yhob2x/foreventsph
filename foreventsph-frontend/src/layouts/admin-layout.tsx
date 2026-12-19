import { DashboardShell } from '@/components/layout/dashboard-shell'

const NAV = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/taxonomy/categories', label: 'Categories' },
  { to: '/admin/taxonomy/event-types', label: 'Event types' },
  { to: '/admin/taxonomy/locations', label: 'Locations' },
]

export function AdminLayout() {
  return <DashboardShell area="Admin" homeTo="/admin" signInPath="/admin/login" nav={NAV} />
}

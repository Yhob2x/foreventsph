import type { ReactNode } from 'react'
import { DashboardShell } from '@/components/layout/dashboard-shell'

const NAV = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/taxonomy/categories', label: 'Categories' },
  { to: '/admin/taxonomy/event-types', label: 'Event types' },
  { to: '/admin/taxonomy/locations', label: 'Locations' },
  { to: '/admin/verifications', label: 'Verification queue' },
  { to: '/admin/publication-review', label: 'Publication review' },
  { to: '/admin/best-of', label: 'Best of foreventsPh' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/event-requests', label: 'Event requests' },
  { to: '/admin/kpis', label: 'KPI report' },
  { to: '/admin/messages', label: 'Message suppliers' },
  { to: '/admin/audit-logs', label: 'Audit logs' },
]

export function AdminLayout({ children }: { children: ReactNode }) {
  return <DashboardShell area="Admin" homeTo="/admin" signInPath="/admin/login" nav={NAV}>{children}</DashboardShell>
}

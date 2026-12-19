import { DashboardShell } from '@/components/layout/dashboard-shell'

const NAV = [
  { to: '/supplier', label: 'Overview', end: true },
  { to: '/supplier/profile', label: 'Business profile' },
]

export function SupplierLayout() {
  return <DashboardShell area="Supplier" homeTo="/supplier" signInPath="/supplier/login" nav={NAV} />
}

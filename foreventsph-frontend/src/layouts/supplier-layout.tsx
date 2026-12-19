import { DashboardShell } from '@/components/layout/dashboard-shell'

const NAV = [
  { to: '/supplier', label: 'Overview', end: true },
  { to: '/supplier/profile', label: 'Business profile' },
  { to: '/supplier/services-packages', label: 'Services and packages' },
  { to: '/supplier/portfolio', label: 'Portfolio' },
  { to: '/supplier/inquiries', label: 'Inquiries' },
  { to: '/supplier/verification', label: 'Verification' },
]

export function SupplierLayout() {
  return <DashboardShell area="Supplier" homeTo="/supplier" signInPath="/supplier/login" nav={NAV} />
}

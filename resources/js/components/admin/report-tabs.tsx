import { Link } from '@inertiajs/react'
import { ProfileNav } from '@/components/profile/profile-layout'
import { tabClass } from '@/components/profile/tab-class'
import { usePageUrl } from '@/hooks/use-search-params'
import { REPORTS } from '@/lib/admin/reports'

/** One menu entry, "Figures", holds the four reports; these tabs switch between them (WP-9.21). */
export function ReportTabs() {
  const { pathname } = usePageUrl()
  return (
    <ProfileNav label="Figures">
      {REPORTS.map(({ to, label }) => <Link key={to} href={to} aria-current={pathname === to ? 'page' : undefined} className={tabClass(pathname === to)}>{label}</Link>)}
    </ProfileNav>
  )
}

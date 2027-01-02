import { Link } from '@inertiajs/react'
import { ProfileNav } from '@/components/profile/profile-layout'
import { tabClass } from '@/components/profile/tab-class'
import { usePageUrl } from '@/hooks/use-search-params'

const TABS = [['/admin/content', 'Overview'], ['/admin/content/library', 'Library'], ['/admin/content/templates', 'Templates']] as const

/** Between the pages of the Content Studio. */
export function ContentTabs() {
  const { pathname } = usePageUrl()
  return (
    <ProfileNav label="Content Studio">
      {TABS.map(([to, label]) => <Link key={to} href={to} aria-current={pathname === to ? 'page' : undefined} className={tabClass(pathname === to)}>{label}</Link>)}
    </ProfileNav>
  )
}

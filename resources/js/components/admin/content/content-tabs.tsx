import { Link } from '@inertiajs/react'
import { chipClass } from '@/components/ui/chip'
import { usePageUrl } from '@/hooks/use-search-params'

const TABS = [['/admin/content', 'Overview'], ['/admin/content/library', 'Library'], ['/admin/content/templates', 'Templates']] as const

/** Between the pages of the Content Studio. */
export function ContentTabs() {
  const { pathname } = usePageUrl()
  return (
    <nav aria-label="Content Studio" className="flex flex-wrap gap-2">
      {TABS.map(([to, label]) => <Link key={to} href={to} aria-current={pathname === to ? 'page' : undefined} className={chipClass(pathname === to)}>{label}</Link>)}
    </nav>
  )
}

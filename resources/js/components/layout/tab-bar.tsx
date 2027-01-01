import { Link } from '@inertiajs/react'
import { BookmarkIcon, CalendarCheckIcon, DashboardIcon, ImagesIcon, LogInIcon, MessagesIcon, PackageIcon, QuoteRequestIcon, SearchIcon, StoreFrontIcon, TagIcon, UserIcon } from 'dafyn'
import type { ComponentType } from 'react'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useMe } from '@/hooks/use-me'
import { usePageUrl } from '@/hooks/use-search-params'
import { useStartOver } from '@/hooks/use-start-over'
import { isStarting } from '@/lib/supplier/status'

type Tab = { to: string; label: string; icon: ComponentType<{ className?: string }>; /** Only this address, not the ones below it. */ exact?: boolean }

const EXPLORE: Tab = { to: '/', label: 'Explore', icon: SearchIcon, exact: true }
const GUEST: Tab[] = [
  EXPLORE,
  { to: '/full-packages', label: 'Packages', icon: PackageIcon },
  { to: '/account/event-requests/new', label: 'Get offers', icon: QuoteRequestIcon },
  { to: '/event-planner', label: 'Planner', icon: CalendarCheckIcon },
  { to: '/sign-in', label: 'Sign in', icon: LogInIcon },
]
const CUSTOMER: Tab[] = [
  EXPLORE,
  { to: '/account/plans', label: 'Plans', icon: CalendarCheckIcon },
  { to: '/account/inquiries', label: 'Inquiries', icon: MessagesIcon },
  { to: '/account/saved', label: 'Saved', icon: BookmarkIcon },
  { to: '/account', label: 'Account', icon: UserIcon, exact: true },
]
const ACCOUNT: Tab = { to: '/account', label: 'Account', icon: UserIcon, exact: true }

function supplierTabs(business: { slug: string; status: string } | null): Tab[] {
  if (!business) return [EXPLORE, ACCOUNT]
  const base = `/supplier/${business.slug}`
  const profile: Tab = { to: base, label: 'Profile', icon: StoreFrontIcon, exact: true }
  const photos: Tab = { to: `${base}/photos`, label: 'Photos', icon: ImagesIcon }
  // Before it is online a business has no inquiries and no numbers, as in the header menu.
  return isStarting(business.status)
    ? [EXPLORE, profile, { to: `${base}/services`, label: 'Services', icon: TagIcon }, photos, ACCOUNT]
    : [EXPLORE, profile, { to: `${base}/inquiries`, label: 'Inquiries', icon: MessagesIcon }, photos, { to: `${base}/dashboard`, label: 'Dashboard', icon: DashboardIcon }]
}

/**
 * The main places of the site at the thumb, on phones only (UI_UX_GUIDELINES §8). A page with its own bar at the bottom
 * (`data-bottom-bar`) shows that one instead; `--tab-bar` in app.css is the room this one takes.
 */
export function TabBar() {
  const { data: me, isPending } = useMe()
  const { active } = useActiveBusiness()
  const { pathname } = usePageUrl()
  const startOver = useStartOver()
  if (me?.roles.some((role) => role === 'admin' || role === 'super_admin')) return null
  // Empty until we know who is here, so a tab never changes under a finger.
  const tabs = isPending ? [] : !me ? GUEST : me.roles.includes('supplier') ? supplierTabs(active) : CUSTOMER
  return (
    <nav aria-label="Quick links" data-tab-bar className="fixed inset-x-0 bottom-0 z-20 h-(--tab-bar) border-t border-border bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
      <ul className="flex h-full">
        {tabs.map(({ to, label, icon: Icon, exact }) => (
          <li key={to} className="min-w-0 flex-1">
            <Link
              href={to}
              onClick={to === '/' ? startOver : undefined}
              aria-current={pathname === to || (!exact && pathname.startsWith(`${to}/`)) ? 'page' : undefined}
              className="group flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:text-brand-strong"
            >
              <span aria-hidden="true" className="flex h-6 w-12 items-center justify-center rounded-full transition-colors duration-150 group-active:bg-muted group-aria-[current=page]:bg-brand-subtle"><Icon className="size-5" /></span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

import type { ReactNode } from 'react'
import { AuditLogIcon, AwardIcon, BookmarkIcon, BookOpenIcon, CalendarHeartIcon, ChartBarIcon, ChartLineIcon, ClipboardListIcon, CreditCardIcon, FlagIcon, HelpIcon, HomeIcon, LayersIcon, MailIcon, MapPinIcon, MegaphoneIcon, PaletteIcon, PartyPopperIcon, PodiumIcon, ReplyIcon, ScaleIcon, SearchIcon, ShareIcon, ShieldCheckIcon, StoreFrontIcon, TagsIcon, TrophyIcon, UsersIcon } from 'dafyn'
import { DashboardShell, type DashboardNavGroup } from '@/components/layout/dashboard-shell'
import { useAdminQueues } from '@/hooks/use-admin-queues'
import { useMe } from '@/hooks/use-me'
import { canOpen } from '@/lib/auth/roles'

const NAV: DashboardNavGroup[] = [
  { items: [{ to: '/admin', label: 'Overview', icon: HomeIcon, end: true }] },
  // Everything that can wait for a decision comes first, in one group, so the counts stand together.
  {
    label: 'Review',
    items: [
      { to: '/admin/verifications', label: 'Verification review', icon: ShieldCheckIcon },
      { to: '/admin/publication-review', label: 'Publication review', icon: StoreFrontIcon },
      { to: '/admin/reports', label: 'Reports', icon: FlagIcon },
      { to: '/admin/review-requests', label: 'Review requests', icon: ReplyIcon },
      { to: '/admin/event-requests', label: 'Event requests', icon: CalendarHeartIcon },
      { to: '/admin/event-plans', label: 'Event plans', icon: ClipboardListIcon },
      { to: '/admin/payments', label: 'Payments', icon: CreditCardIcon },
      { to: '/admin/support', label: 'Customer support', icon: HelpIcon },
    ],
  },
  {
    label: 'Promote',
    items: [
      { to: '/admin/best-of', label: 'Best of foreventsPh', icon: AwardIcon },
      { to: '/admin/best-of-month', label: 'Best of the month', icon: TrophyIcon },
      { to: '/admin/rankings', label: 'Rankings review', icon: PodiumIcon },
      { to: '/admin/featured', label: 'Featured (paid)', icon: MegaphoneIcon },
      { to: '/admin/guides', label: 'Guides', icon: BookOpenIcon },
      { to: '/admin/content', label: 'Content Studio', icon: ShareIcon },
      { to: '/admin/promo-templates', label: 'Promo templates', icon: PaletteIcon },
    ],
  },
  {
    label: 'Suppliers and users',
    items: [
      { to: '/admin/users', label: 'Users', icon: UsersIcon },
      { to: '/admin/messages', label: 'Message suppliers', icon: MailIcon },
      { to: '/admin/plans', label: 'Plans', icon: LayersIcon },
    ],
  },
  {
    label: 'Lists',
    items: [
      { to: '/admin/taxonomy/categories', label: 'Categories', icon: TagsIcon },
      { to: '/admin/taxonomy/event-types', label: 'Event types', icon: PartyPopperIcon },
      { to: '/admin/taxonomy/locations', label: 'Locations', icon: MapPinIcon },
      { to: '/admin/search-words', label: 'Search words', icon: BookmarkIcon },
    ],
  },
  {
    label: 'Figures and history',
    items: [
      { to: '/admin/kpis', label: 'KPI report', icon: ChartBarIcon },
      { to: '/admin/market', label: 'Market report', icon: ScaleIcon },
      { to: '/admin/search', label: 'Search report', icon: SearchIcon },
      { to: '/admin/event-plan-analytics', label: 'Event planner report', icon: ChartLineIcon },
      { to: '/admin/audit-logs', label: 'Audit logs', icon: AuditLogIcon },
    ],
  },
]

export function AdminLayout({ children }: { children: ReactNode }) {
  const counts = useAdminQueues()
  const { data: me } = useMe()
  const nav = NAV.map((group) => ({ ...group, items: group.items.filter((item) => canOpen(me, item.to)) }))
  return <DashboardShell area="Admin" homeTo="/admin" signInPath="/admin/login" nav={nav} counts={counts}>{children}</DashboardShell>
}

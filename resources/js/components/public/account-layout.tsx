import { Link } from '@inertiajs/react'
import { BellIcon, BookmarkIcon, GridIcon, ClipboardListIcon, LifebuoyIcon, MailOpenIcon, MessagesIcon, type DafynIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { ProfileNav } from '@/components/profile/profile-layout'
import { sectionLinkClass, sectionNavClass } from '@/components/public/section-nav'
import { useMe } from '@/hooks/use-me'
import { useUnreadCount } from '@/hooks/use-notifications'

const LINKS: { href: string; label: string; icon: DafynIcon; customerOnly?: boolean }[] = [
  { href: '/account', label: 'Overview', icon: GridIcon },
  { href: '/account/plans', label: 'Plans', icon: ClipboardListIcon },
  { href: '/account/event-requests', label: 'Event requests', icon: MailOpenIcon, customerOnly: true },
  { href: '/account/inquiries', label: 'Inquiries', icon: MessagesIcon },
  { href: '/account/saved', label: 'Saved', icon: BookmarkIcon },
  { href: '/account/notifications', label: 'Notifications', icon: BellIcon },
  { href: '/account/support', label: 'Support', icon: LifebuoyIcon },
]

/** The signed-in person's own pages (UI_UX_GUIDELINES §10): one menu for all of them, tabs on phones and a side list from `lg`. */
export function AccountLayout({ current, children }: { current: string; children: ReactNode }) {
  const { data: me } = useMe()
  const unread = useUnreadCount(!!me).data ?? 0
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-6 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:items-start lg:gap-10 lg:py-10">
      <ProfileNav label="Your account" className={sectionNavClass}>
        {/* Shown until the account says otherwise, so the row does not jump for customers. */}
        {LINKS.filter((link) => !link.customerOnly || !me || me.roles.includes('customer') || current === link.href).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={href === current ? 'page' : undefined} className={sectionLinkClass(href === current)}>
            <Icon aria-hidden="true" className="size-5 shrink-0" />{label}
            {/* `relative` keeps the hidden word inside the scrolling row; without it phones could scroll the page sideways. */}
            {href === '/account/notifications' && unread > 0 && <span className="relative rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground tabular-nums">{unread > 99 ? '99+' : unread}<span className="sr-only"> unread</span></span>}
          </Link>
        ))}
      </ProfileNav>
      <section className="mt-6 min-w-0 pb-10 lg:mt-0">{children}</section>
    </div>
  )
}

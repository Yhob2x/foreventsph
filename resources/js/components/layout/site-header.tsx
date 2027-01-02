import { useQuery } from '@tanstack/react-query'
import { BellIcon, LogOutIcon, MenuIcon, SearchIcon } from 'dafyn'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, router, usePage } from '@inertiajs/react'
import { formatDateTime } from '@/lib/admin/format'
import { HelpButton } from '@/components/help/help-dialog'
import { InstallItem } from '@/components/layout/install-app'
import { BrandWordmark } from '@/components/layout/brand-wordmark'
import { SearchBox } from '@/components/public/search-box'
import { Loading, SkeletonText } from '@/components/skeletons'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness } from '@/hooks/use-business'
import { usePageUrl } from '@/hooks/use-search-params'
import { useMe } from '@/hooks/use-me'
import { useStartOver } from '@/hooks/use-start-over'
import { useMarkRead, useUnreadCount } from '@/hooks/use-notifications'
import { OfflineBar } from '@/components/layout/offline-bar'
import { SIGN_OUT_FAILED, useSignOut } from '@/hooks/use-sign-out'
import { isStarting } from '@/lib/supplier/status'
import { rememberSearch } from '@/lib/public/search-session'
import { listNotifications, notificationsKey } from '@/lib/public/notifications'

const MENU = [
  { to: '/services', label: 'Services and packages', start: true },
  { to: '/calendar', label: 'Calendar' },
  { to: '/inquiries', label: 'Inquiries' },
  { to: '/dashboard', label: 'Dashboard' },
]

const menuItem = 'flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-sm hover:bg-muted'
// No display class here: callers add `inline-flex` or `hidden sm:inline-flex`, else `hidden` is overridden.
// The current section is teal with an underline (UX_UI_AUDIT G-15; teal by owner request 2026-12-25).
const navLink = 'min-h-11 items-center px-2 text-base font-bold underline-offset-[10px] transition-colors duration-150 hover:text-brand-strong aria-[current=page]:text-brand aria-[current=page]:underline aria-[current=page]:decoration-2'
const pill = 'h-11 shrink-0 items-center rounded-full bg-primary px-3 text-sm font-semibold whitespace-nowrap text-primary-foreground hover:bg-brand-hover sm:px-5'
/** For guests: the page's own button is the filled one. */
const pillOutline = 'h-11 shrink-0 items-center rounded-full border border-foreground/40 px-3 text-sm font-semibold whitespace-nowrap hover:border-foreground sm:px-5'

/**
 * Disclosure menu for the header (WP-2.3a): a button that opens a panel of links. Escape closes it
 * and returns focus to the button; a click outside or on an item closes it too.
 */
const avatarButton = 'flex size-11 items-center justify-center overflow-hidden rounded-full bg-brand-subtle text-sm font-bold text-brand-strong'

function HeaderMenu({ label, trigger, className = '', buttonClass = avatarButton, panelClass = 'w-64', children }: {
  label: string
  trigger: ReactNode
  className?: string
  buttonClass?: string
  panelClass?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return (
    <div
      ref={root}
      className={`relative ${className}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          button.current?.focus()
        }
      }}
      // Tab past the last item closes it too; clicks outside are handled above.
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className={buttonClass}
      >
        {trigger}
      </button>
      {open && (
        <div id={id} onClick={(event) => {
          setOpen(false)
          // Help opens over the page: when it closes, focus comes back here, because its own item is gone by then.
          if ((event.target as Element).closest('[aria-haspopup=dialog]')) button.current?.focus()
        }} className={`absolute right-0 z-40 mt-2 max-h-[calc(100dvh-var(--header-height)-var(--tab-bar)-1rem)] overflow-y-auto overscroll-contain rounded-lg border border-border bg-white p-2 shadow-md animate-in fade-in-0 slide-in-from-top-0.5 duration-150 ${panelClass}`}>
          {children}
        </div>
      )}
    </div>
  )
}

/** The avatar menu, ending in Sign out. The request lives outside the panel: a failure still shows after the menu was closed. */
function AccountMenu({ trigger, signOutTo, children }: { trigger: ReactNode; signOutTo: string; children: ReactNode }) {
  const signOut = useSignOut(signOutTo)
  return (
    <>
      <HeaderMenu label="Account menu" trigger={trigger}>
        {children}
        {/* Keeps the menu open while it works. */}
        <button type="button" disabled={signOut.isPending} onClick={(event) => { event.stopPropagation(); signOut.mutate() }} className={menuItem}>
          <LogOutIcon aria-hidden="true" className="size-4" />
          {signOut.isPending ? 'Signing out…' : 'Sign out'}
        </button>
      </HeaderMenu>
      {signOut.isError && (
        <div className="fixed inset-x-4 bottom-[calc(var(--tab-bar)+1.5rem)] z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg border border-destructive/30 bg-white py-1 pr-1 pl-4 shadow-md">
          <p role="alert" className="flex-1 py-2 text-sm text-destructive">{SIGN_OUT_FAILED}</p>
          <button type="button" onClick={signOut.reset} className="min-h-11 rounded-md px-3 text-sm font-semibold hover:bg-muted">Close</button>
        </div>
      )}
    </>
  )
}

function HeaderSearch() {
  const search = (text: string) => {
    const q = text.trim()
    rememberSearch(q)
    router.visit(q ? `/?q=${encodeURIComponent(q)}` : '/')
  }
  return (
    <form
      role="search"
      onSubmit={(event) => { event.preventDefault(); search(String(new FormData(event.currentTarget).get('q') ?? '')) }}
      className="hidden flex-1 lg:block lg:max-w-xl"
    >
      <div className="relative">
        <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
        <SearchBox
          id="header-search"
          label="Search foreventsPh"
          onSearch={search}
          placeholder="Search photographers, caterers, venues…"
          className="h-11 w-full rounded-full border border-transparent bg-muted pr-4 pl-11 text-sm placeholder:text-muted-foreground outline-none focus:border-ring focus:bg-white"
        />
      </div>
    </form>
  )
}

const formatWhen = (value: string | null) => value ? formatDateTime(value) : ''

/** Latest 10 notifications; mounted only while the bell menu is open, so it fetches on open. */
function NotificationPanel() {
  const list = useQuery({ queryKey: [...notificationsKey, 1], queryFn: () => listNotifications(1) })
  const markRead = useMarkRead()
  const heading = useRef<HTMLParagraphElement>(null)
  const items = list.data?.data.slice(0, 10) ?? []
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-3 py-1">
        <p ref={heading} tabIndex={-1} className="font-semibold">Notifications</p>
        {items.some((item) => !item.read_at) && (
          // Keeps the menu open: the panel closes on any other click. The button goes away, so focus moves to the heading.
          <button type="button" onClick={(event) => { event.stopPropagation(); heading.current?.focus(); markRead.mutate(null) }} className="min-h-11 rounded-md px-2 text-sm font-semibold text-brand-strong hover:bg-muted">
            Mark all as read
          </button>
        )}
      </div>
      {list.isPending ? (
        <Loading label="Loading notifications…">
          {[0, 1, 2].map((i) => <div key={i} className="px-3 py-2"><SkeletonText className="w-3/5" /><SkeletonText lines={2} /></div>)}
        </Loading>
      ) : !list.data ? (
        <div className="px-3 py-2">
          <p role="alert" className="text-sm text-destructive">We could not load your notifications.</p>
          {/* Keeps the menu open: the panel closes on any other click. */}
          <button type="button" onClick={(event) => { event.stopPropagation(); void list.refetch() }} className="min-h-11 text-sm font-semibold text-brand-strong underline">Try again</button>
        </div>
      ) : items.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">You have no notifications yet.</p>
      ) : (
        <ul className="max-h-96 overflow-y-auto">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.link ?? '/account/notifications'}
                onClick={() => { if (!item.read_at) markRead.mutate(item.id) }}
                className="block min-h-11 rounded-md px-3 py-2 hover:bg-muted"
              >
                <span className={`block text-sm ${item.read_at ? '' : 'font-semibold'}`}>
                  {!item.read_at && <span className="sr-only">Unread: </span>}{item.title}
                </span>
                <span className="block text-sm text-muted-foreground">{item.body}</span>
                <span className="block text-xs text-muted-foreground">{formatWhen(item.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <hr className="my-2 border-border" />
      <Link href="/account/notifications" className={menuItem}>See all notifications</Link>
    </>
  )
}

/** Header bell with the unread count as text (WP-2.7). In-app only: no email, push or sockets. */
export function NotificationBell() {
  const unread = useUnreadCount(true).data ?? 0
  return (
    <HeaderMenu
      label={`Notifications, ${unread} unread`}
      buttonClass="relative flex size-11 items-center justify-center rounded-full hover:bg-muted"
      panelClass="w-80 max-w-[calc(100vw-2rem)] max-sm:fixed max-sm:right-4"
      trigger={
        <>
          <BellIcon aria-hidden="true" className="size-5" />
          {unread > 0 && (
            <span aria-hidden="true" className="absolute top-1 right-1 min-w-5 rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </>
      }
    >
      <NotificationPanel />
    </HeaderMenu>
  )
}

/** Signed-in supplier: "Add photos" pill and avatar menu (business name, sections, sign out). */
function SupplierAccount() {
  const { data: me } = useMe()
  const { active } = useActiveBusiness()
  const business = useBusiness(active?.id)
  const name = active?.name ?? 'My profile'
  const logo = business.data?.logo?.url
  // Slug URLs directly; the /supplier/portfolio and /supplier/profile redirects are only for old links.
  const photos = active ? `/supplier/${active.slug}/photos` : '/supplier/portfolio'

  return (
    <>
      <Link href={photos} className={`hidden sm:inline-flex ${pill}`}>Add photos</Link>
      <NotificationBell />
      <AccountMenu signOutTo="/supplier/login" trigger={logo ? <img src={logo} alt="" className="size-full object-cover" /> : name.charAt(0).toUpperCase()}>
        <Link href={active ? `/supplier/${active.slug}` : '/supplier/profile'} className="block rounded-md px-3 py-2 hover:bg-muted">
          <span className="block truncate font-semibold">{name}</span>
          <span className="text-sm text-muted-foreground">View your profile</span>
        </Link>
        <hr className="my-2 border-border" />
        {/* The same sections as the profile tabs of a business that is not online yet. */}
        {active && MENU.filter((item) => !isStarting(active.status) || item.start).map((item) => (
          <Link key={item.to} href={`/supplier/${active.slug}${item.to}`} className={menuItem}>{item.label}</Link>
        ))}
        <Link href={photos} className={menuItem}>Manage photos</Link>
        <hr className="my-2 border-border" />
        <Link href="/account/saved" className={menuItem}>Saved</Link>
        <Link href="/account/plans" className={menuItem}>My plans</Link>
        <Link href="/account/inquiries" className={menuItem}>My inquiries</Link>
        {me?.roles.includes('customer') && <Link href="/account/event-requests" className={menuItem}>Event requests</Link>}
        <Link href="/account/notifications" className={menuItem}>Notifications</Link>
        <Link href="/account/support" className={menuItem}>Support tickets</Link>
        <Link href="/account#settings" className={menuItem}>Account settings</Link>
        <hr className="my-2 border-border" />
        <Link href="/event-planner" className={`${menuItem} lg:hidden`}>Event planner</Link>
        <Link href="/full-packages" className={`${menuItem} xl:hidden`}>Full packages</Link>
        <HelpButton className={menuItem} />
        <Link href="/about" className={`${menuItem} sm:hidden`}>About foreventsPh</Link>
        <InstallItem className={menuItem} />
      </AccountMenu>
    </>
  )
}

/** Signed-in customer: avatar menu with account settings and sign out (WP-2.1). */
function CustomerAccount({ name }: { name: string }) {
  return (
    <>
    <NotificationBell />
    <AccountMenu signOutTo="/" trigger={name.charAt(0).toUpperCase()}>
      <Link href="/account" className="block rounded-md px-3 py-2 hover:bg-muted">
        <span className="block truncate font-semibold">{name}</span>
        <span className="text-sm text-muted-foreground">Your account</span>
      </Link>
      <hr className="my-2 border-border" />
      <Link href="/account/saved" className={menuItem}>Saved</Link>
      <Link href="/account/plans" className={menuItem}>My plans</Link>
      <Link href="/account/inquiries" className={menuItem}>Inquiries</Link>
      <Link href="/account/event-requests" className={menuItem}>Event requests</Link>
      <Link href="/account/notifications" className={menuItem}>Notifications</Link>
      <Link href="/account/support" className={menuItem}>Support tickets</Link>
      <Link href="/account#settings" className={menuItem}>Account settings</Link>
      <hr className="my-2 border-border" />
      <Link href="/event-planner" className={`${menuItem} sm:hidden`}>Event planner</Link>
      <Link href="/full-packages" className={`${menuItem} xl:hidden`}>Full packages</Link>
      <HelpButton className={menuItem} />
      <Link href="/about" className={`${menuItem} lg:hidden`}>About foreventsPh</Link>
      <InstallItem className={menuItem} />
      <hr className="my-2 border-border" />
      <Link href="/supplier/register" className={menuItem}>List your business</Link>
    </AccountMenu>
    </>
  )
}

/** Signed-in admin on public pages: Admin and Sign out (WP-2.3a). */
function AdminAccount({ name }: { name: string }) {
  return (
    <>
      <Link href="/admin" className={`inline-flex ${pill}`}>Admin</Link>
      <AccountMenu signOutTo="/admin/login" trigger={name.charAt(0).toUpperCase()}>
        <p className="truncate px-3 py-2 font-semibold">{name}</p>
        <hr className="my-2 border-border" />
        <Link href="/admin" className={menuItem}>Admin</Link>
        <Link href="/about" className={`${menuItem} lg:hidden`}>About foreventsPh</Link>
      </AccountMenu>
    </>
  )
}

/**
 * One Behance-style top bar for the whole site (ADR-0005): wordmark, Explore, About, search, and
 * on the right either the guest links or the signed-in account.
 */
export function SiteHeader() {
  const { data: me } = useMe()
  const pathname = usePageUrl().pathname
  const home = pathname === '/'
  const { component } = usePage()
  const isSupplier = !!me?.roles.includes('supplier')
  const isAdmin = !!me && (me.roles.includes('admin') || me.roles.includes('super_admin'))
  const startOver = useStartOver()

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:gap-8 lg:px-8">
        <Link href="/" onClick={startOver} aria-label="foreventsPh home" className="flex min-h-11 shrink-0 items-center rounded-md"><BrandWordmark className="font-bold max-sm:gap-1 sm:text-xl" /></Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-4 sm:flex">
          {/* Explore is Home since WP-2.2b; phones use the search icon, which keeps the bar inside 360 px. */}
          <Link href="/" onClick={startOver} aria-current={home ? 'page' : undefined} className={`hidden sm:inline-flex ${navLink}`}>Explore</Link>
          <Link href="/event-planner" aria-current={['/event-planner', '/event-plans'].some((path) => pathname.startsWith(path)) ? 'page' : undefined} className={`hidden whitespace-nowrap ${isSupplier ? 'lg:inline-flex' : 'sm:inline-flex'} ${navLink}`}>Event planner</Link>
          <Link href="/full-packages" aria-current={pathname === '/full-packages' ? 'page' : undefined} className={`hidden whitespace-nowrap xl:inline-flex ${navLink}`}>Full packages</Link>
          {/* Below lg the bar has room for one of the two: the planner, which is for customers, or About. */}
          <Link href="/about" aria-current={pathname === '/about' ? 'page' : undefined} className={`hidden ${isSupplier ? 'sm:inline-flex' : 'lg:inline-flex'} ${navLink}`}>About</Link>
        </nav>
        {/* Discovery pages have their own search bar with filters; a second one beside it only raises the question which to use. */}
        {!['home', 'public/category', 'public/location', 'public/town-service'].includes(component) && <HeaderSearch />}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
          {/* Below lg the bar has no room for the search pill, so offer a search icon (UI_UX_GUIDELINES §8). */}
          <Link
            href="/"
            onClick={(event) => {
              const box = document.getElementById('home-search')
              if (!box) return startOver()
              event.preventDefault() // already on Home: go to its search box, keep the filters
              box.focus()
            }}
            aria-label="Search" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted lg:hidden">
            <SearchIcon aria-hidden="true" className="size-5" />
          </Link>
          {isSupplier ? (
            <SupplierAccount />
          ) : isAdmin ? (
            <AdminAccount name={me.name} />
          ) : me ? (
            <CustomerAccount name={me.name} />
          ) : (
            <>
              <Link href="/sign-in" className="hidden min-h-11 items-center px-3 text-sm font-semibold hover:text-brand-strong md:inline-flex">Sign in</Link>
              {/* Below 360 px the bar has no room for it, so it moves into the menu. */}
              <Link href="/supplier/register" className={`hidden min-[360px]:inline-flex ${pillOutline}`}>For suppliers</Link>
              {/* Below xl it holds the links the bar has no room for. */}
              <HeaderMenu label="Menu" className="xl:hidden" buttonClass="flex size-11 items-center justify-center rounded-full hover:bg-muted" panelClass="w-56" trigger={<MenuIcon aria-hidden="true" className="size-5" />}>
                <Link href="/sign-in" className={`${menuItem} md:hidden`}>Sign in</Link>
                <Link href="/supplier/register" className={`${menuItem} min-[360px]:hidden`}>For suppliers</Link>
                <Link href="/account/event-requests/new" className={menuItem}>Ask for offers</Link>
                <Link href="/event-planner" className={`${menuItem} sm:hidden`}>Event planner</Link>
                <Link href="/full-packages" className={menuItem}>Full packages</Link>
                <Link href="/about" className={`${menuItem} lg:hidden`}>About foreventsPh</Link>
                <HelpButton className={menuItem} />
                <Link href="/contact" className={menuItem}>Contact</Link>
                <InstallItem className={menuItem} />
                <hr className="my-2 border-border sm:hidden" />
                <div className="flex sm:hidden"><Link href="/terms" className={menuItem}>Terms</Link><Link href="/privacy" className={menuItem}>Privacy</Link></div>
              </HeaderMenu>
            </>
          )}
        </div>
      </div>
      <OfflineBar />
    </header>
  )
}

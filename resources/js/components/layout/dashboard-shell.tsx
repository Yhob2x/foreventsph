import { Link } from '@inertiajs/react'
import { CloseIcon, MenuIcon } from 'dafyn'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { MeStatus } from '@/components/auth/me-status'
import { BrandWordmark } from '@/components/layout/brand-wordmark'
import { NotificationBell } from '@/components/layout/site-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'
import { usePageUrl } from '@/hooks/use-search-params'
import { OfflineBar } from '@/components/layout/offline-bar'
import { SIGN_OUT_FAILED, useSignOut } from '@/hooks/use-sign-out'
import { cn } from '@/lib/utils'

export type DashboardNavItem = { to: string; label: string; icon: ComponentType<{ className?: string }>; end?: boolean; /** Other pages that belong to this entry. */ holds?: string[] }
export type DashboardNavGroup = { label?: string; items: DashboardNavItem[] }

type Props = {
  area: string
  homeTo: string
  signInPath: string
  nav: DashboardNavGroup[]
  /** Items waiting, by nav path; 0 and unknown show nothing. */
  counts?: Record<string, number | undefined>
  children: ReactNode
}

function NavLinks({ nav, counts = {}, onNavigate }: Pick<Props, 'nav' | 'counts'> & { onNavigate?: () => void }) {
  const { pathname } = usePageUrl()
  // The menu is longer than most screens: keep the current page in sight, also when more items come with the permissions.
  const current = useRef<HTMLAnchorElement>(null)
  const size = nav.reduce((total, group) => total + group.items.length, 0)
  useEffect(() => { current.current?.scrollIntoView?.({ block: 'nearest' }) }, [pathname, size])
  return (
    <div className="grid gap-4 p-3">
      {nav.map((group, index) => (
        <div key={group.label ?? index}>
          {group.label && <p className="px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground">{group.label}</p>}
          <ul className="grid gap-0.5">
            {group.items.map(({ to, label, icon: Icon, end, holds }) => {
              const isActive = end ? pathname === to : (pathname === to || pathname.startsWith(`${to}/`) || !!holds?.includes(pathname))
              const count = counts[to]
              return (
                <li key={to}>
                  <Link
                    ref={isActive ? current : undefined}
                    href={to}
                    onClick={onNavigate}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={count ? `${label}, ${count} waiting` : undefined}
                    className={cn(
                      'flex min-h-11 items-center gap-3 rounded-md border-l-2 px-3 text-sm transition-colors lg:min-h-9',
                      isActive
                        ? 'border-primary bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
                        : 'border-transparent text-sidebar-foreground hover:bg-sidebar-accent',
                    )}
                  >
                    <span aria-hidden="true" className={isActive ? 'text-brand-strong' : 'text-muted-foreground'}><Icon className="size-5" /></span>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {!!count && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground tabular-nums">{count}</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

/**
 * Admin dashboard shell (UI_UX_GUIDELINES §8, §12): a fixed sidebar from `lg`, a menu button that
 * opens the same links in a side sheet below it, sign out in the top bar.
 */
export function DashboardShell({ area, homeTo, signInPath, nav, counts, children }: Props) {
  const { data: me } = useMe()
  const [menuOpen, setMenuOpen] = useState(false)
  const waiting = Object.values(counts ?? {}).reduce<number>((sum, count) => sum + (count ?? 0), 0)
  const signOut = useSignOut(signInPath)

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="relative -ml-2 size-11 lg:hidden" aria-label={waiting ? `Open menu, ${waiting} waiting` : 'Open menu'}>
                  <MenuIcon className="size-6" />
                  {waiting > 0 && <span aria-hidden="true" className="absolute top-1 right-0.5 min-w-4 rounded-full bg-primary px-1 text-[0.625rem] leading-4 font-semibold text-primary-foreground tabular-nums">{waiting > 99 ? '99+' : waiting}</span>}
                </Button>
              </DialogTrigger>
              <DialogPortal>
                <DialogOverlay />
                <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto bg-background pb-[env(safe-area-inset-bottom)] shadow-lg outline-none data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left">
                  <div className="flex h-16 items-center justify-between border-b border-border pr-2 pl-6">
                    <DialogTitle>{area} menu</DialogTitle>
                    <DialogClose asChild>
                      <Button variant="ghost" size="icon" className="size-11" aria-label="Close menu"><CloseIcon className="size-5" /></Button>
                    </DialogClose>
                  </div>
                  <nav aria-label={area}><NavLinks nav={nav} counts={counts} onNavigate={() => setMenuOpen(false)} /></nav>
                  <Link href="/" className="mx-3 mb-3 flex min-h-11 items-center rounded-md border-t border-border px-3 text-sm font-medium md:hidden">View site</Link>
                </DialogPrimitive.Content>
              </DialogPortal>
            </Dialog>
            <Link href={homeTo} aria-label={`foreventsPh ${area.toLowerCase()} home`} className="flex min-h-11 min-w-0 items-center gap-2 rounded-md sm:gap-3">
              {/* Only the mark on the narrowest phones, where the name would be cut off. */}
              <BrandWordmark className="max-[359px]:[&>span]:hidden" />
              <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground max-sm:sr-only">{area}</span>
            </Link>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/" className="hidden min-h-11 items-center text-sm font-medium hover:text-brand-strong md:inline-flex">View site</Link>
            {me && <NotificationBell />}
            {me && <span className="hidden max-w-48 truncate text-sm text-muted-foreground md:inline">{me.name}</span>}
            <Button variant="outline" className="h-11 px-4 md:h-10" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
              {signOut.isPending ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
        {signOut.isError && <p role="alert" className="border-t border-border px-4 py-2 text-right text-sm text-destructive sm:px-6">{SIGN_OUT_FAILED}</p>}
        <OfflineBar />
      </header>

      <div className="flex flex-1">
        <nav aria-label={area} className="sticky top-(--header-height) hidden h-[calc(100dvh-var(--header-height))] w-64 shrink-0 overflow-y-auto border-r border-border bg-sidebar lg:block">
          <NavLinks nav={nav} counts={counts} />
        </nav>
        <main id="main" className="min-w-0 flex-1">
          {me === null ? <MeStatus /> : children}
        </main>
      </div>
    </div>
  )
}

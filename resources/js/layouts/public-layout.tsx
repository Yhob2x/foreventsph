import { Link, usePage } from '@inertiajs/react'
import { useEffect, type ReactNode } from 'react'
import { HelpButton, HelpDialog } from '@/components/help/help-dialog'
import { InstallOffer } from '@/components/layout/install-app'
import { SiteHeader } from '@/components/layout/site-header'
import { TabBar } from '@/components/layout/tab-bar'
import { usePageUrl } from '@/hooks/use-search-params'
import { cn } from '@/lib/utils'

const CURRENT_YEAR = new Date().getFullYear()
const footerLink = 'inline-flex min-h-11 shrink-0 items-center hover:text-foreground'

export function PublicLayout({ children }: { children: ReactNode }) {
  // Home is a long page, so its footer is a slim bar fixed at the bottom, as on Behance (WP-2.2c). Phones have the tab bar there; the links are in the menu.
  const home = usePageUrl().pathname === '/'
  // Pages without anything to show yet are not linked (WP-9.13), except Full packages (owner decision 2026-12-26).
  const { hasGuides, hasEventPlans } = usePage<{ hasGuides?: boolean; hasEventPlans?: boolean }>().props
  // Keyboard focus scrolls cards into view above the fixed bar, not under it (WCAG 2.4.11).
  useEffect(() => {
    document.documentElement.style.scrollPaddingBottom = home ? '4rem' : ''
    return () => {
      document.documentElement.style.scrollPaddingBottom = ''
    }
  }, [home])
  const links = <>
    <Link href="/event-planner" className={footerLink}>Event planner</Link>
    {hasEventPlans && <Link href="/event-plans" className={footerLink}>Event plans</Link>}
    {hasGuides && <Link href="/guides" className={footerLink}>Guides</Link>}
    <Link href="/full-packages" className={footerLink}>Full packages</Link>
    <Link href="/about" className={footerLink}>About</Link>
    <Link href="/contact" className={footerLink}>Contact</Link>
    <Link href="/terms" className={footerLink}>Terms</Link>
    <Link href="/privacy" className={footerLink}>Privacy</Link>
  </>
  return <div className="flex min-h-dvh flex-col pb-(--tab-bar)">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
    <SiteHeader />
    <InstallOffer />
    <main id="main" className={cn('flex-1', home && 'sm:pb-16')}>{children}</main>
    {home ? (
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white max-sm:hidden">
        <div className="mx-auto flex w-full max-w-[1600px] items-center gap-x-5 overflow-x-auto px-4 text-sm font-semibold whitespace-nowrap text-muted-foreground sm:px-6 lg:px-8">
          {/* The two actions and Help first: on a small screen the rest scrolls out of view. */}
          <Link href="/account/event-requests/new" className={cn(footerLink, 'text-foreground')}>Ask for offers</Link>
          <Link href="/supplier/register" className={cn(footerLink, 'text-brand-strong')}>List your business</Link>
          <HelpButton className={footerLink} />
          {links}
          <p className="ml-auto shrink-0 text-foreground">© {CURRENT_YEAR} foreventsPh</p>
        </div>
      </footer>
    ) : (
      <footer className="border-t border-border"><div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8"><p className="shrink-0 font-semibold text-foreground">© {CURRENT_YEAR} foreventsPh</p><div className="flex flex-wrap gap-x-5 font-semibold"><Link href="/?view=suppliers" className={footerLink}>Explore suppliers</Link><HelpButton className={footerLink} />{links}</div></div></footer>
    )}
    <TabBar />
    <HelpDialog />
  </div>
}

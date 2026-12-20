import { Link, Outlet } from 'react-router'
import { SiteHeader } from '@/components/layout/site-header'

const CURRENT_YEAR = new Date().getFullYear()

export function PublicLayout() {
  return <div className="flex min-h-dvh flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
    <SiteHeader />
    <main id="main" className="flex-1"><Outlet /></main>
    <footer className="border-t border-border"><div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"><p className="font-semibold text-foreground">© {CURRENT_YEAR} foreventsPh</p><div className="flex flex-wrap gap-x-5 font-semibold"><Link to="/?view=suppliers" className="inline-flex min-h-11 items-center hover:text-foreground">Explore suppliers</Link><Link to="/about" className="inline-flex min-h-11 items-center hover:text-foreground">About</Link><Link to="/contact" className="inline-flex min-h-11 items-center hover:text-foreground">Contact</Link><Link to="/terms" className="inline-flex min-h-11 items-center hover:text-foreground">Terms</Link><Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-foreground">Privacy</Link></div></div></footer>
  </div>
}

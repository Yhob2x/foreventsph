import { Link, Outlet } from 'react-router'
import { BrandWordmark } from '@/components/layout/brand-wordmark'
const CURRENT_YEAR = new Date().getFullYear()
export function PublicLayout() {
  return <div className="flex min-h-dvh flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
    <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label="foreventsPh home" className="rounded-md"><BrandWordmark /></Link>
        <nav aria-label="Main navigation" className="flex items-center gap-2 sm:gap-5">
          <Link to="/explore" className="min-h-11 inline-flex items-center px-2 text-sm font-medium hover:text-brand-strong">Explore</Link>
          <Link to="/supplier/register" className="min-h-11 inline-flex items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground sm:px-4">For suppliers</Link>
        </nav>
      </div>
    </header>
    <main id="main" className="flex-1"><Outlet /></main>
    <footer className="border-t border-border"><div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-7 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"><p>© {CURRENT_YEAR} foreventsPh</p><div className="flex flex-wrap gap-x-5 gap-y-2"><Link to="/explore" className="hover:text-foreground">Explore suppliers</Link><Link to="/about" className="hover:text-foreground">About</Link><Link to="/contact" className="hover:text-foreground">Contact</Link><Link to="/terms" className="hover:text-foreground">Terms</Link><Link to="/privacy" className="hover:text-foreground">Privacy</Link></div></div></footer>
  </div>
}

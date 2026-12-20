import { Search } from 'lucide-react'
import type { FormEvent } from 'react'
import { Link, Outlet, useNavigate } from 'react-router'
import { BrandWordmark } from '@/components/layout/brand-wordmark'

const CURRENT_YEAR = new Date().getFullYear()

/** Behance-style top bar (ADR-0005): wordmark, bold links, search pill, supplier pill. */
function HeaderSearch() {
  const navigate = useNavigate()
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    void navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')
  }
  return (
    <form role="search" onSubmit={submit} className="hidden flex-1 md:block md:max-w-xl">
      <label htmlFor="header-search" className="sr-only">Search suppliers</label>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id="header-search"
          name="q"
          type="search"
          placeholder="Search photographers, caterers, venues…"
          className="h-10 w-full rounded-full border border-transparent bg-muted pr-4 pl-11 text-sm placeholder:text-muted-foreground focus:border-ring focus:bg-white"
        />
      </div>
    </form>
  )
}

export function PublicLayout() {
  return <div className="flex min-h-dvh flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
    <header className="sticky top-0 z-30 border-b border-border bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
        <Link to="/" aria-label="foreventsPh home" className="rounded-md"><BrandWordmark className="text-xl font-bold" /></Link>
        <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-4">
          <Link to="/explore" className="inline-flex min-h-11 items-center px-2 text-base font-bold hover:text-brand-strong">Explore</Link>
          <Link to="/about" className="hidden min-h-11 items-center px-2 text-base font-bold hover:text-brand-strong sm:inline-flex">About</Link>
        </nav>
        <HeaderSearch />
        <div className="ml-auto flex items-center gap-2">
          <Link to="/supplier/login" className="hidden min-h-11 items-center px-3 text-sm font-semibold hover:text-brand-strong sm:inline-flex">Sign in</Link>
          <Link to="/supplier/register" className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-brand-hover">For suppliers</Link>
        </div>
      </div>
    </header>
    <main id="main" className="flex-1"><Outlet /></main>
    <footer className="border-t border-border"><div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"><p className="font-semibold text-foreground">© {CURRENT_YEAR} foreventsPh</p><div className="flex flex-wrap gap-x-5 gap-y-2 font-semibold"><Link to="/explore" className="hover:text-foreground">Explore suppliers</Link><Link to="/about" className="hover:text-foreground">About</Link><Link to="/contact" className="hover:text-foreground">Contact</Link><Link to="/terms" className="hover:text-foreground">Terms</Link><Link to="/privacy" className="hover:text-foreground">Privacy</Link></div></div></footer>
  </div>
}

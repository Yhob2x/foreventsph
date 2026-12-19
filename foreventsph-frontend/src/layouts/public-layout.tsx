import { Link, Outlet } from 'react-router'
import { BrandWordmark } from '@/components/layout/brand-wordmark'

const CURRENT_YEAR = new Date().getFullYear()

/** Public marketplace shell: header, main landmark, footer. */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>

      <header className="border-b border-border">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="foreventsPh home" className="rounded-md">
            <BrandWordmark />
          </Link>
          <p className="text-sm text-muted-foreground">Kabankalan City · Negros Occidental</p>
        </div>
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <p>© {CURRENT_YEAR} foreventsPh</p>
          <p>Discover trusted event suppliers.</p>
        </div>
      </footer>
    </div>
  )
}

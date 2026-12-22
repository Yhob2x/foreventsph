import { Link, router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrandWordmark } from '@/components/layout/brand-wordmark'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageUrl } from '@/hooks/use-search-params'
import { logout, meQueryKey } from '@/lib/auth/api'
import { cn } from '@/lib/utils'

export type DashboardNavItem = { to: string; label: string; end?: boolean }

type Props = {
  area: string
  homeTo: string
  signInPath: string
  nav: DashboardNavItem[]
  topBarExtra?: ReactNode
  children: ReactNode
}

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    'flex min-h-11 items-center rounded-md border-l-2 px-3 text-sm whitespace-nowrap',
    isActive
      ? 'border-primary bg-sidebar-accent font-medium text-sidebar-accent-foreground'
      : 'border-transparent text-sidebar-foreground hover:bg-sidebar-accent',
  )
}

/**
 * Dashboard shell for the supplier and admin areas (UI_UX_GUIDELINES §8, §11, §12): sidebar on
 * large screens, a scrollable row of links on small ones, sign out in the top bar.
 */
export function DashboardShell({ area, homeTo, signInPath, nav, topBarExtra, children }: Props) {
  const { data: me } = useMe()
  const { pathname } = usePageUrl()
  const queryClient = useQueryClient()
  const signOut = useMutation({
    mutationFn: () => logout(),
    onSettled: () => {
      queryClient.setQueryData(meQueryKey, null)
      router.visit(signInPath, { replace: true })
    },
  })

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <header className="border-b border-border">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <Link href={homeTo} aria-label={`foreventsPh ${area.toLowerCase()} home`} className="flex items-center gap-3 rounded-md">
            <BrandWordmark />
            <span className="text-sm text-muted-foreground">{area}</span>
          </Link>
          <div className="flex items-center gap-3">
            {topBarExtra}
            {me && <span className="hidden text-sm text-muted-foreground md:inline">{me.name}</span>}
            <Button variant="outline" size="lg" className="h-11" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
              {signOut.isPending ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        <nav aria-label={area} className="border-b border-border bg-sidebar lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
          <ul className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:p-3">
            {nav.map((item) => {
              const isActive = item.end ? pathname === item.to : pathname.startsWith(item.to)
              return <li key={item.to}>
                <Link href={item.to} className={navClass({ isActive })} aria-current={isActive ? 'page' : undefined}>
                  {item.label}
                </Link>
              </li>
            })}
          </ul>
        </nav>
        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  )
}

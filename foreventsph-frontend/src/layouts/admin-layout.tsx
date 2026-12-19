import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { BrandWordmark } from '@/components/layout/brand-wordmark'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { logout, meQueryKey } from '@/lib/auth/api'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/taxonomy/categories', label: 'Categories' },
  { to: '/admin/taxonomy/event-types', label: 'Event types' },
  { to: '/admin/taxonomy/locations', label: 'Locations' },
]

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    'flex min-h-11 items-center rounded-md border-l-2 px-3 text-sm whitespace-nowrap',
    isActive
      ? 'border-primary bg-sidebar-accent font-medium text-sidebar-accent-foreground'
      : 'border-transparent text-sidebar-foreground hover:bg-sidebar-accent',
  )
}

/** Admin shell (UI_UX_GUIDELINES §8, §12): sidebar on large screens, scrollable tab row on small ones. */
export function AdminLayout() {
  const { data: me } = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const signOut = useMutation({
    mutationFn: () => logout(),
    onSettled: () => {
      queryClient.setQueryData(meQueryKey, null)
      void navigate('/admin/login', { replace: true })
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
          <Link to="/admin" aria-label="foreventsPh admin home" className="flex items-center gap-3 rounded-md">
            <BrandWordmark />
            <span className="text-sm text-muted-foreground">Admin</span>
          </Link>
          <div className="flex items-center gap-3">
            {me && <span className="hidden text-sm text-muted-foreground sm:inline">{me.name}</span>}
            <Button variant="outline" size="lg" className="h-11" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
              {signOut.isPending ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        <nav aria-label="Admin" className="border-b border-border bg-sidebar lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
          <ul className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:p-3">
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className={navClass}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <main id="main" className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

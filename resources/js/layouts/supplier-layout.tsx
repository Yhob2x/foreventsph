import type { ReactNode } from 'react'
import { HelpDialog } from '@/components/help/help-dialog'
import { InstallOffer } from '@/components/layout/install-app'
import { SiteHeader } from '@/components/layout/site-header'
import { TabBar } from '@/components/layout/tab-bar'
import { useActiveBusiness } from '@/hooks/use-active-business'

/** Supplier area (ADR-0005): the site's top bar; the supplier's sections are tabs on their profile. */
export function SupplierLayout({ children }: { children: ReactNode }) {
  const { active } = useActiveBusiness()
  return (
    <div className="flex min-h-dvh flex-col pb-(--tab-bar)">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <SiteHeader />
      <InstallOffer />
      <main id="main" className="min-w-0 flex-1">
        {active?.read_only && (
          <p role="note" className="border-b border-border bg-muted px-4 py-3 text-center text-sm">
            You can only view {active.name}: its plan has no room for more editors. Ask the owner to make room.
          </p>
        )}
        {children}
      </main>
      <TabBar />
      <HelpDialog />
    </div>
  )
}

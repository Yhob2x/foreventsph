import type { ReactNode } from 'react'
import { SiteHeader } from '@/components/layout/site-header'

/** Supplier area (ADR-0005): the site's top bar; the supplier's sections are tabs on their profile. */
export function SupplierLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  )
}

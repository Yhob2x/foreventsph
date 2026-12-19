import { ApiStatus } from '@/components/system/api-status'
import { usePageTitle } from '@/hooks/use-page-title'

/**
 * Phase 0 placeholder. The real portfolio-first homepage is a Phase 1 work
 * item and must follow documentation/design.md.
 */
export function HomePage() {
  usePageTitle()

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <p className="text-sm font-medium text-brand-strong">Project foundation · Phase 0</p>
      <h1 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Discover trusted event suppliers. Showcase your work. Connect with customers.
      </h1>
      <p className="mt-4 max-w-2xl text-base text-muted-foreground">
        The foreventsPh marketplace is under construction. This page only verifies that the frontend and API are
        connected.
      </p>

      <div className="mt-10 max-w-3xl">
        <ApiStatus />
      </div>
    </div>
  )
}

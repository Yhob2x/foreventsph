import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { DiscoveryLayout, EmptyPanel, SupplierSection, WorkGrid } from '@/components/public/discovery'
import { PageLoadError } from '@/components/public/page-load-error'
import { useDiscoveryState, useWorkFeed } from '@/hooks/use-discovery'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { discoveryKeys, getLocation, type PublicLocation } from '@/lib/public/discovery'

/** Work and suppliers serving one place, with Home's toolbar and the location fixed (WP-2.3a). */
export function LocationPage({ slug, location: initialData }: { slug: string; /** Sent with the page, so the heading never waits. */ location?: PublicLocation }) {
  const location = useQuery({ queryKey: discoveryKeys.location(slug), queryFn: () => getLocation(slug), enabled: !!slug, initialData })
  const state = useDiscoveryState({ location: slug })
  const feed = useWorkFeed(state)
  usePublicSeo(
    location.data?.name ? `Event suppliers in ${location.data.name}` : 'Suppliers by location',
    location.data ? `Browse published event suppliers serving ${location.data.name}.` : 'Explore local event suppliers by location.',
  )

  if (location.isError && !location.data) {
    return <PageLoadError error={location.error} title="Location not available" text="This location is not open on foreventsPh yet." back="Browse all suppliers" onRetry={() => void location.refetch()} />
  }

  const filtered = !!state.q || state.activeFilters > 0
  // A real, open place where nobody is listed yet: say so plainly, not as an error (WP-2.3a).
  const none = location.data && (
    <EmptyPanel title={`No suppliers serve ${location.data.name} yet.`}>
      <p className="mt-2 text-muted-foreground">New suppliers join foreventsPh often. See what is available elsewhere.</p>
      <Button asChild className="mt-5"><Link href="/">Back to Home</Link></Button>
    </EmptyPanel>
  )

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      <section className="pt-6 pb-4">
        <Link href="/" className="text-sm text-brand-strong underline">All work</Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Suppliers serving {location.data?.name ?? '…'}</h1>
        {location.data?.parent && <p className="mt-2 text-muted-foreground">{location.data.parent.name}</p>}
      </section>
      <DiscoveryLayout state={state}>
        {state.view === 'suppliers' ? (
          <SupplierSection state={state} empty={none} />
        ) : (
          <section aria-label="Work" className="pb-16">
            <WorkGrid
              feed={feed}
              empty={filtered ? (
                <EmptyPanel title="No work matches your search.">
                  <p className="mt-2 text-muted-foreground">Try other words, or remove a filter.</p>
                  <Button asChild variant="outline" className="mt-5 h-11"><Link href={state.clearHref}>Clear search and filters</Link></Button>
                </EmptyPanel>
              ) : none}
            />
          </section>
        )}
      </DiscoveryLayout>
    </div>
  )
}

export default LocationPage

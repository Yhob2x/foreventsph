import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { DiscoveryLayout, EmptyPanel, SupplierSection, WorkGrid } from '@/components/public/discovery'
import { PageLoadError } from '@/components/public/page-load-error'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { useDiscoveryState, useWorkFeed } from '@/hooks/use-discovery'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { discoveryKeys, getLocation, type PublicLocation } from '@/lib/public/discovery'

/** Work and suppliers serving one place, with Home's toolbar and the location fixed (WP-2.3a). */
export function LocationPage({ slug, location: initialData, services = [] }: { slug: string; /** Sent with the page, so the heading never waits. */ location?: PublicLocation; /** Services with a business here, most first (WP-5.2). */ services?: { slug: string; name: string; businesses: number }[] }) {
  const location = useQuery({ queryKey: discoveryKeys.location(slug), queryFn: () => getLocation(slug), enabled: !!slug, initialData })
  const state = useDiscoveryState({ location: slug }, 'suppliers') // as the heading says
  const feed = useWorkFeed(state)
  usePublicSeo(
    location.data?.name ? `Event suppliers in ${location.data.name}` : 'Suppliers by location',
    location.data ? `Browse published event suppliers serving ${location.data.name}.` : 'Explore local event suppliers by location.',
  )

  if (location.isError && !location.data) {
    return <PageLoadError error={location.error} title="Location not available" text="This location is not open on foreventsPh yet." back="Browse all suppliers" onRetry={() => void location.refetch()} />
  }

  // A real, open place where nobody is listed yet: say so plainly, not as an error (WP-2.3a).
  const none = location.data && (
    <EmptyPanel title={`No suppliers serve ${location.data.name} yet.`}>
      <p className="mt-2 text-muted-foreground">New suppliers join foreventsPh often. See what is available elsewhere.</p>
      <Button asChild className="mt-5"><Link href="/">Back to Home</Link></Button>
    </EmptyPanel>
  )

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      <section className="pt-3 pb-4">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">All work</Link>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Suppliers serving {location.data?.name ?? '…'}</h1>
        {location.data?.parent && <p className="mt-2 text-muted-foreground">{location.data.parent.name}</p>}
        {services.length > 0 && (
          <nav aria-label={`Services in ${location.data?.name ?? 'this place'}`} className="mt-4">
            <ul className="relative -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {services.map((service) => (
                <li key={service.slug} className="shrink-0">
                  <Link href={`/locations/${slug}/${service.slug}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold transition-colors duration-150 hover:border-foreground">
                    <ServiceIcon slug={service.slug} className="size-4 text-brand-strong" />{service.name}
                    <span className="font-normal text-muted-foreground">{service.businesses.toLocaleString('en-PH')}<span className="sr-only"> {service.businesses === 1 ? 'business' : 'businesses'}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </section>
      <DiscoveryLayout state={state}>
        {state.view === 'suppliers' ? (
          <SupplierSection state={state} empty={none} />
        ) : (
          <section aria-label="Work" className="pb-16">
            <WorkGrid state={state} feed={feed} empty={none} />
          </section>
        )}
      </DiscoveryLayout>
    </div>
  )
}

export default LocationPage

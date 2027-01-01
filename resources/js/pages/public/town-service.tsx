import { Link } from '@inertiajs/react'
import { DiscoveryLayout, EmptyPanel, SupplierSection, WorkGrid } from '@/components/public/discovery'
import { Button } from '@/components/ui/button'
import { useDiscoveryState, useWorkFeed } from '@/hooks/use-discovery'
import { usePublicSeo } from '@/hooks/use-public-seo'

type Props = { location: { slug: string; name: string }; category: { slug: string; name: string; presentation: string } }

/** One service in one town (WP-5.2): the category page with the town fixed as well. */
export function TownServicePage({ location, category }: Props) {
  const state = useDiscoveryState({ category: category.slug, location: location.slug }, category.presentation === 'menu' || category.presentation === 'catalog' ? 'suppliers' : 'work')
  const feed = useWorkFeed(state)
  usePublicSeo(`${category.name} in ${location.name}`, `See the work, packages and prices of ${category.name.toLowerCase()} suppliers that serve ${location.name}, and contact them directly.`)

  const empty = (title: string) => (
    <EmptyPanel title={title}>
      <p className="mt-2 text-muted-foreground">See who else serves {location.name}, or ask several suppliers at once.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button asChild className="h-11"><Link href={`/locations/${location.slug}?view=suppliers`}>All suppliers in {location.name}</Link></Button>
        <Button asChild variant="outline" className="h-11"><Link href="/account/event-requests/new">Ask for offers</Link></Button>
      </div>
    </EmptyPanel>
  )

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      <section className="pt-3 pb-4">
        <Link href={`/locations/${location.slug}`} className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">All services in {location.name}</Link>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-balance">{category.name} in {location.name}</h1>
      </section>
      <DiscoveryLayout state={state}>
        {state.view === 'suppliers' ? (
          <SupplierSection state={state} empty={empty(`No ${category.name.toLowerCase()} suppliers serve ${location.name} yet.`)} />
        ) : (
          <section aria-label="Work" className="pb-16"><WorkGrid state={state} feed={feed} empty={empty(`No ${category.name.toLowerCase()} photos from ${location.name} yet.`)} /></section>
        )}
      </DiscoveryLayout>
    </div>
  )
}

export default TownServicePage

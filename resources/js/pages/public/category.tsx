import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { DiscoveryLayout, EmptyPanel, SupplierSection, WorkGrid } from '@/components/public/discovery'
import { PageLoadError } from '@/components/public/page-load-error'
import { Button } from '@/components/ui/button'
import { useDiscoveryState, useWorkFeed } from '@/hooks/use-discovery'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { discoveryKeys, getCategory, type PublicCategory } from '@/lib/public/discovery'

/** One category's work and suppliers, with Home's toolbar and the category fixed (WP-2.3a). */
export function CategoryPage({ slug, category: initialData }: { slug: string; /** Sent with the page, so the heading never waits. */ category?: PublicCategory }) {
  const category = useQuery({ queryKey: discoveryKeys.category(slug), queryFn: () => getCategory(slug), enabled: !!slug, initialData })
  // Menu and catalog categories open on Suppliers: the choice is not only visual (WP-2.12, §7).
  const state = useDiscoveryState({ category: slug }, category.data?.presentation === 'menu' || category.data?.presentation === 'catalog' ? 'suppliers' : 'work')
  const feed = useWorkFeed(state)
  usePublicSeo(
    category.data?.name ? `${category.data.name} suppliers` : 'Category suppliers',
    category.data?.description ?? 'Explore published event suppliers in this category.',
  )

  if (category.isError && !category.data) {
    return <PageLoadError error={category.error} title="Category not available" text="This category is inactive or has no published suppliers." back="Browse all suppliers" onRetry={() => void category.refetch()} />
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      <section className="pt-6 pb-4">
        <Link href="/" className="text-sm text-brand-strong underline">All work</Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{category.data?.name ?? 'Loading category…'}</h1>
        {category.data?.description && <p className="mt-2 max-w-2xl text-muted-foreground">{category.data.description}</p>}
      </section>
      <DiscoveryLayout state={state}>
        {state.view === 'suppliers' ? (
          <SupplierSection state={state} />
        ) : (
          <section aria-label="Work" className="pb-16">
            <WorkGrid
              feed={feed}
              empty={(
                <EmptyPanel title={state.q || state.activeFilters > 0 ? 'No work matches your search.' : 'No published work in this category yet.'}>
                  <p className="mt-2 text-muted-foreground">{state.q || state.activeFilters > 0 ? 'Try other words, or remove a filter.' : 'Suppliers are still adding photos.'}</p>
                  {(state.q || state.activeFilters > 0) && <Button asChild variant="outline" className="mt-5 h-11"><Link href={state.clearHref}>Clear search and filters</Link></Button>}
                </EmptyPanel>
              )}
            />
          </section>
        )}
      </DiscoveryLayout>
    </div>
  )
}

export default CategoryPage

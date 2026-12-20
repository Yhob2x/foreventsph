import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { Masonry } from '@/components/profile/profile-layout'
import { FeedCard } from '@/components/public/feed-card'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { feedKey, getFeed } from '@/lib/public/feed'
import { cn } from '@/lib/utils'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

function chipClass(active: boolean) {
  return cn(
    'inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap',
    active ? 'border-foreground bg-foreground text-white' : 'border-border bg-white hover:border-foreground',
  )
}

/** Home: Behance-style masonry feed of real portfolio work (ADR-0005, UI_UX_GUIDELINES §9). */
export function HomePage() {
  usePublicSeo('', 'Discover local event suppliers, explore their portfolios, and compare services for your celebration in Kabankalan City.')
  const [params] = useSearchParams()
  const category = params.get('category') ?? ''
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const feed = useInfiniteQuery({
    queryKey: feedKey(category),
    queryFn: ({ pageParam }) => getFeed(category, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
  })
  const items = feed.data?.pages.flatMap((page) => page.data) ?? []
  const withWork = categories.data?.filter((c) => c.published_supplier_count > 0) ?? []

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      <section className="flex flex-col gap-4 py-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">Find the people behind your best celebrations.</h1>
          <p className="mt-2 text-lg text-muted-foreground">Real work from event suppliers around Kabankalan City.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <Button asChild size="lg"><Link to="/explore">Explore suppliers</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/supplier/register">List your business</Link></Button>
        </div>
      </section>

      {withWork.length > 0 && (
        <nav aria-label="Filter work by category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-6 sm:mx-0 sm:px-0">
          <Link to="/" aria-current={category === '' ? 'true' : undefined} className={chipClass(category === '')}>All</Link>
          {withWork.map((c) => (
            <Link key={c.slug} to={`/?category=${c.slug}`} aria-current={category === c.slug ? 'true' : undefined} className={chipClass(category === c.slug)}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      <section aria-labelledby="feed-heading" className="pb-16">
        <h2 id="feed-heading" className="sr-only">Latest work</h2>
        {feed.isPending ? (
          <p role="status" className="py-16 text-center text-muted-foreground">Loading work…</p>
        ) : feed.isError ? (
          <p role="alert" className="py-16 text-center">We could not load the latest work. Refresh the page to try again.</p>
        ) : items.length === 0 ? (
          <div className="rounded-lg bg-muted px-6 py-16 text-center">
            <p className="text-lg font-semibold">No published work here yet.</p>
            <p className="mt-2 text-muted-foreground">Suppliers in Kabankalan City are setting up their profiles. Are you one of them?</p>
            <Button asChild className="mt-5"><Link to="/supplier/register">Show your work</Link></Button>
          </div>
        ) : (
          <>
            <Masonry wide>{items.map((item) => <FeedCard key={item.id} item={item} />)}</Masonry>
            {feed.hasNextPage && (
              <div className="mt-8 flex justify-center">
                <Button variant="outline" size="lg" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
                  {feed.isFetchingNextPage ? 'Loading…' : 'Load more'}
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}

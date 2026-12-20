import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { SearchIcon } from 'dafyn'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { FormAlert } from '@/components/auth/form-alert'
import { Masonry } from '@/components/profile/profile-layout'
import { FeedCard } from '@/components/public/feed-card'
import { PhotoViewer } from '@/components/public/photo-viewer'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { feedKey, getFeed } from '@/lib/public/feed'
import { cn } from '@/lib/utils'
import { toApiError } from '@/lib/api'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

function chipClass(active: boolean) {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap',
    active ? 'border-foreground bg-foreground text-white' : 'border-border bg-white hover:border-foreground',
  )
}

/** Home: Behance-style masonry feed of real portfolio work (ADR-0005, UI_UX_GUIDELINES §9). */
export function HomePage() {
  usePublicSeo('', 'Discover local event suppliers, explore their portfolios, and compare services for your celebration in Kabankalan City.')
  const [params] = useSearchParams()
  const category = params.get('category') ?? ''
  // Signed-in users with topics see "For you" first (WP-2.1); "All" stays one tap away.
  const interests = useMe().data?.interests ?? []
  const forYou = interests.length > 0 && !category && params.get('feed') !== 'all'
  const followed = forYou ? interests : []
  const navigate = useNavigate()
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, staleTime: 300_000 })
  const places = locations.data?.filter((l) => l.type === 'city' || l.type === 'municipality') ?? []
  // "What + Where" search (UI_UX_GUIDELINES §9): hands off to the directory with URL filters.
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = new URLSearchParams()
    const q = String(form.get('q') ?? '').trim()
    const where = String(form.get('location') ?? '')
    if (q) next.set('q', q)
    if (where) next.set('location', where)
    void navigate(`/explore${next.size ? `?${next}` : ''}`)
  }
  const feed = useInfiniteQuery({
    queryKey: feedKey(category, followed),
    queryFn: ({ pageParam }) => getFeed(category, pageParam, { followed }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
  })
  const items = feed.data?.pages.flatMap((page) => page.data) ?? []
  // Keyed by photo id, so a feed change (Back, another category) closes the viewer instead of showing another photo.
  const [openId, setOpenId] = useState<string | null>(null)
  const openPhoto = openId ? items.findIndex((item) => item.id === openId) : -1
  const withWork = categories.data?.filter((c) => c.published_supplier_count > 0) ?? []

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      <section className="flex flex-col gap-5 py-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">Find the people behind your best celebrations.</h1>
          <p className="mt-2 text-lg text-muted-foreground">Real work from event suppliers around Kabankalan City.</p>
        </div>
        <form role="search" aria-label="Find suppliers" onSubmit={search} className="flex w-full flex-col gap-2 sm:flex-row lg:max-w-2xl">
          <label htmlFor="home-what" className="sr-only">What do you need?</label>
          <div className="relative flex-1">
            <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <input id="home-what" name="q" type="search" placeholder="Photographer, catering, lights…" className="h-11 w-full rounded-full border border-border bg-white pr-4 pl-11 text-base focus:border-ring" />
          </div>
          <label htmlFor="home-where" className="sr-only">Where is your event?</label>
          <select id="home-where" name="location" defaultValue="" className="h-11 rounded-full border border-border bg-white px-4 text-base sm:w-56">
            <option value="">Anywhere in Negros</option>
            {places.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
          <Button type="submit" size="lg" className="h-11">Search</Button>
        </form>
      </section>

      {withWork.length > 0 && (
        <nav aria-label="Filter work by category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-6 sm:mx-0 sm:px-0">
          {interests.length > 0 && (
            <Link to="/" aria-current={forYou ? 'true' : undefined} className={chipClass(forYou)}>For you</Link>
          )}
          <Link
            to={interests.length > 0 ? '/?feed=all' : '/'}
            aria-current={category === '' && !forYou ? 'true' : undefined}
            className={chipClass(category === '' && !forYou)}
          >
            All
          </Link>
          {withWork.map((c) => (
            <Link key={c.slug} to={`/?category=${c.slug}`} aria-current={category === c.slug ? 'true' : undefined} className={chipClass(category === c.slug)}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      <section aria-labelledby="feed-heading" className="pb-16">
        <h2 id="feed-heading" className="sr-only">{forYou ? 'Work for you' : 'Latest work'}</h2>
        {feed.isPending ? (
          <p role="status" className="py-16 text-center text-muted-foreground">Loading work…</p>
        ) : feed.isError ? (
          <div className="py-8"><FormAlert error={toApiError(feed.error)} onRetry={() => void feed.refetch()} /></div>
        ) : items.length === 0 && forYou ? (
          <div className="rounded-lg bg-muted px-6 py-16 text-center">
            <p className="text-lg font-semibold">No work in your topics yet.</p>
            <p className="mt-2 text-muted-foreground">Suppliers are still adding photos. See everything for now, or change your topics.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button asChild><Link to="/?feed=all">See all work</Link></Button>
              <Button asChild variant="outline"><Link to="/topics">Change topics</Link></Button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-lg bg-muted px-6 py-16 text-center">
            <p className="text-lg font-semibold">No published work here yet.</p>
            <p className="mt-2 text-muted-foreground">Suppliers in Kabankalan City are setting up their profiles. Are you one of them?</p>
            <Button asChild className="mt-5"><Link to="/supplier/register">Show your work</Link></Button>
          </div>
        ) : (
          <>
            <Masonry wide>{items.map((item) => <FeedCard key={item.id} item={item} onOpen={() => setOpenId(item.id)} />)}</Masonry>
            {openPhoto >= 0 && (
              <PhotoViewer
                photos={items.map((item) => ({
                  id: item.id,
                  url: item.image.large_url,
                  alt: item.alt_text ?? item.caption ?? `Work by ${item.supplier.name}`,
                  caption: item.caption,
                  supplier: { slug: item.supplier.slug, name: item.supplier.name, category: item.supplier.category?.slug ?? null },
                }))}
                index={openPhoto}
                onIndex={(index) => setOpenId(items[index].id)}
                onClose={() => setOpenId(null)}
              />
            )}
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

      {/* "For suppliers" band before the footer (UI_UX_GUIDELINES §9). */}
      <section aria-labelledby="for-suppliers-heading" className="mb-16 flex flex-col items-start gap-4 rounded-lg bg-brand-subtle px-6 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <div>
          <h2 id="for-suppliers-heading" className="text-2xl font-bold tracking-tight">Do you run an event business in Kabankalan City?</h2>
          <p className="mt-2 text-muted-foreground">Show your work, get found by people planning events, and receive inquiries on Messenger. Free to start.</p>
        </div>
        <Button asChild size="lg" className="h-11 shrink-0"><Link to="/supplier/register">List your business</Link></Button>
      </section>
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { CalendarSearchIcon } from 'dafyn'
import { HeroCarousel } from '@/components/public/hero-carousel'
import type { HeroSlide } from '@/components/public/hero-slide-text'
import { FormAlert } from '@/components/auth/form-alert'
import { CategoryChip } from '@/components/public/category-chip'
import { ScrollRow } from '@/components/public/scroll-row'
import { BestOfRow, DiscoveryLayout, EmptyPanel, NewSuppliersRow, SupplierSection, WorkGrid } from '@/components/public/discovery'
import { Loading, SkeletonButton } from '@/components/skeletons'
import { useDiscoveryState, useWallWorks, useWorkFeed } from '@/hooks/use-discovery'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { useMe } from '@/hooks/use-me'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { toApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

/** The open area's name: the one active city or municipality, else Negros (WP-2.3a; WP-5.5 opens more towns). */
function useServiceAreaName() {
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const towns = locations.data?.filter((l) => l.type === 'city' || l.type === 'municipality') ?? []
  return towns.length === 1 ? towns[0].name : 'Negros'
}

/** Home: Behance-style grid of real portfolio work, 24 at a time (ADR-0005, UI_UX_GUIDELINES §9, WP-9.45). */
/** Last month's published "Best of the month", sent by the server (PageController::home). */
type HomeProps = { bestOfMonth?: { month: string; title: string } | null; /** Whether this browser has a session, so guests never wait for `me`. */ signedIn?: boolean; /** Whether "Best of foreventsPh" has picks: its place is held while they load, and never without any. */ hasPicks?: boolean; /** Whether any ranking has a supplier on it. */ hasRankings?: boolean; /** Whether enough suppliers are new for the "New on foreventsPh" row (WP-9.20). */ hasNew?: boolean; /** The guest hero as admins set it (WP-9.39): the slides that are on, and the photos of the first. */ heroSlides?: HeroSlide[]; heroPhotos?: string[] }

export function HomePage({ bestOfMonth, signedIn = false, hasPicks = true, hasRankings = false, hasNew = false, heroSlides = [], heroPhotos = [] }: HomeProps) {
  const area = useServiceAreaName()
  usePublicSeo('', `Discover local event suppliers, explore their portfolios, and compare services for your celebration in ${area}.`)
  const state = useDiscoveryState()
  const { view, category, q, activeFilters, workSort, href, params } = state
  // Signed-in users with topics see "For you" first (WP-2.1); any search or filter shows matches from everyone.
  const { data: me, isPending: meLoading } = useMe()
  const interests = me?.interests ?? []
  const plain = view === 'work' && !category && params.get('feed') !== 'all' && !q && activeFilters === 0
  const forYou = plain && interests.length > 0
  // For a signed-in user the plain feed waits for the account, so it is not loaded twice for people with topics.
  const feed = useWorkFeed(state, forYou ? interests : [], !plain || !signedIn || !meLoading)
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  // "For you" comes first for people with topics, so the row waits for a signed-in visitor's account too.
  const chipsLoading = categories.isPending || (signedIn && meLoading)
  // Guests on the plain page get the hero; everyone else keeps the slim heading, so work starts higher (WP-9.38).
  const guest = plain && !workSort && !signedIn && !me
  const works = useWallWorks(feed.isError ? [] : feed.data?.pages[0]?.data, guest && hasPicks)
  const slides = guest ? heroSlides.filter((slide) => slide.key !== 'suppliers' || works?.length !== 0) : []
  const hero = slides.length > 0
  const withWork = categories.data?.filter((c) => c.published_supplier_count > 0) ?? []

  return (
    <>
    {hero && <HeroCarousel slides={slides} area={area} photos={heroPhotos} works={works} />}
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
      {/* Phones: a shorter heading and subtitle, so work starts in the top half of the screen (UX_UI_AUDIT G-17). */}
      {hero ? <div className="h-3" /> : <section className="pt-4 pb-3 sm:pt-6 sm:pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-balance sm:text-4xl">Find the people behind your best celebrations.</h1>
          <p className="mt-1 text-sm text-muted-foreground sm:mt-2 sm:text-lg"><span className="sm:hidden">Event</span><span className="hidden sm:inline">Real work from event</span> suppliers around {area}. Look around, then message them for free.</p>
        </div>
      </section>}

      <DiscoveryLayout state={state}>
        <div className="flex items-start gap-2 pb-4">
          {chipsLoading ? (
            <Loading label="Loading categories…" className="flex gap-2 overflow-hidden py-1 pl-1">
              {[0, 1, 2, 3, 4, 5].map((i) => <SkeletonButton key={i} className={i === 0 ? 'w-14' : 'w-32 rounded-md'} />)}
            </Loading>
          ) : withWork.length > 0 && (
            <ScrollRow as="nav" label="Filter by category" className="-mr-4 flex gap-2 py-1 pr-4 pl-1 sm:mr-0 sm:pr-0">
              {interests.length > 0 && view === 'work' && (
                <Link href={href({ category: '', feed: '', q: '', location: '', event: '', date: '', min_price: '', max_price: '', verified: '', packages: '' })} aria-current={forYou ? 'true' : undefined} className={chipClass(forYou)}>For you</Link>
              )}
              <Link
                href={href({ category: '', feed: interests.length > 0 && view === 'work' ? 'all' : '' })}
                aria-current={category === '' && !forYou ? 'true' : undefined}
                className={chipClass(category === '' && !forYou)}
              >
                All
              </Link>
              {withWork.map((c) => (
                <CategoryChip key={c.slug} category={c} to={href({ category: c.slug, feed: '' })} active={category === c.slug} />
              ))}
            </ScrollRow>
          )}
          {categories.isError && !categories.data && <FormAlert error={toApiError(categories.error)} onRetry={() => void categories.refetch()} />}
        </div>

        {view === 'suppliers' ? (
          <SupplierSection state={state} />
        ) : (
          <>
            {/* Only on the plain Work tab: any search, filter, category or sort shows matches instead (WP-2.4). */}
            {!category && !q && activeFilters === 0 && !workSort && (
              <p className="flex flex-wrap gap-2 pb-4">
                <Link href={`${href({ view: 'suppliers' })}#date-search`} className={chipClass(false)}><CalendarSearchIcon aria-hidden="true" className="size-4" />Find who is free on your date</Link>
                {bestOfMonth && <Link href={`/best-of/${bestOfMonth.month}`} className={chipClass(false)}>{bestOfMonth.title}</Link>}
                {hasRankings && <Link href="/rankings" className={chipClass(false)}>Supplier rankings</Link>}
              </p>
            )}
            {!category && !q && activeFilters === 0 && !workSort && hasPicks && <BestOfRow />}
            <section aria-labelledby="feed-heading" className="pb-16">
              <div className={cn('flex items-center justify-between gap-3 pb-4', me && 'min-h-11')}>
                <h2 id="feed-heading" className="scroll-mt-[calc(var(--header-height)+5rem)] font-bold">{forYou ? 'For you' : workSort === 'appreciated' ? 'Most appreciated' : workSort === 'viewed' ? 'Most viewed' : q || activeFilters > 0 ? 'Matching work' : 'Latest work'}</h2>
                {me && (
                  <Button asChild variant="outline" className="h-11 rounded-full px-4">
                    <Link href="/topics">Personalize your feed</Link>
                  </Button>
                )}
              </div>
              <WorkGrid
                state={state}
                feed={feed}
                topics={forYou}
                empty={forYou ? (
                  <EmptyPanel title="No work in your topics yet.">
                    <p className="mt-2 text-muted-foreground">Suppliers are still adding photos. See everything for now, or change your topics.</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      <Button asChild><Link href="/?feed=all">See all work</Link></Button>
                      <Button asChild variant="outline"><Link href="/topics">Change topics</Link></Button>
                    </div>
                  </EmptyPanel>
                ) : (
                  <EmptyPanel title="No published work here yet.">
                    <p className="mt-2 text-muted-foreground">Suppliers in {area} are setting up their profiles. Are you one of them?</p>
                    <Button asChild className="mt-5"><Link href="/supplier/register">Show your work</Link></Button>
                  </EmptyPanel>
                )}
              />
            </section>
            {/* After the work, so photos start on the first screen also under the hero. */}
            {plain && !workSort && hasNew && <NewSuppliersRow />}
          </>
        )}
      </DiscoveryLayout>
    </div>
    </>
  )
}

export default HomePage

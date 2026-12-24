import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, LoaderIcon } from 'dafyn'
import { useState } from 'react'
import { Link, router } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { FadeImage } from '@/components/public/fade-image'
import { CategoryIcon } from '@/components/supplier/category-icon'
import { SkeletonTiles } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { meQueryKey, setInterests, type Me } from '@/lib/auth/api'
import { feedKey, getFeed, type FeedPage } from '@/lib/public/feed'
import { listCategories, publicTaxonomyKeys, type PublicCategory } from '@/lib/taxonomy/public'
import { cn } from '@/lib/utils'
import { safeCustomerRedirect } from '@/lib/auth/redirect'

/**
 * Pick the event topics you care about (onboarding, WP-2.1). The picks are saved on the account and
 * target the user's own "For you" feed on Home; they never change anyone else's ranking.
 */
export function TopicsPage() {
  usePageTitle('Pick your topics')
  const { data: me, isPending } = useMe()

  if (!me && !isPending) return <MeStatus />
  return <TopicPicker key={me?.id ?? 'loading'} me={me ?? null} />
}

/** `me` is null while the account loads: the picker shows its shape, and the topics start to load beside it. */
function TopicPicker({ me }: { me: Me | null }) {
  const [params] = useSearchParams()
  const welcome = params.get('welcome') === '1'
  const done = safeCustomerRedirect(params.get('redirect'))
  const queryClient = useQueryClient()
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, staleTime: 300_000 })
  const [selected, setSelected] = useState<string[]>(me?.interests ?? [])

  const save = useMutation({
    mutationFn: async () => {
      const updated = await setInterests(selected)
      // Load the first page of the new feed while the overlay shows, so Home opens ready.
      await queryClient.prefetchInfiniteQuery({
        queryKey: feedKey('', updated.interests),
        queryFn: ({ pageParam }: { pageParam: string | null }) => getFeed('', pageParam, { followed: updated.interests }),
        initialPageParam: null as string | null,
        getNextPageParam: (last: FeedPage) => last.meta.next_cursor,
      })
      return updated
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Me | null>(meQueryKey, (old) => old && updated)
      router.visit(done, { replace: true })
    },
  })

  const loading = !me || categories.isPending

  const toggle = (slug: string) =>
    setSelected((current) => (current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug]))

  const names = (categories.data ?? []).filter((c) => selected.includes(c.slug)).map((c) => c.name)

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-muted px-4 py-8 sm:py-14">
      <section className="mx-auto flex w-full max-w-4xl flex-col rounded-xl bg-white shadow-xl">
        <header className="px-6 pt-8 sm:px-10 sm:pt-10">
          <h1 className="text-3xl font-semibold tracking-tight">What are you planning?</h1>
          <p className="mt-2 text-lg text-muted-foreground">Pick one or more topics. We use them to show you work you will like first.</p>
        </header>

        <div className="px-6 py-8 sm:px-10">
          <FormAlert error={save.isError ? toApiError(save.error) : null} />
          {loading && <SkeletonTiles label="Loading topics…" className="grid gap-4 sm:grid-cols-2" />}
          {me && categories.isError && !categories.data && <FormAlert error={toApiError(categories.error)} onRetry={() => void categories.refetch()} />}
          {me && categories.data && (
            <ul className="grid gap-4 sm:grid-cols-2">
              {categories.data.map((category) => (
                <li key={category.slug}>
                  <TopicTile category={category} on={selected.includes(category.slug)} onToggle={() => toggle(category.slug)} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-4 rounded-b-xl border-t border-border bg-white px-6 py-4 sm:px-10">
          <p aria-live="polite" className="mr-auto text-sm text-muted-foreground">
            {selected.length === 0 ? 'Pick at least one topic to continue.' : `${selected.length} selected.`}
          </p>
          <Link href={welcome ? done : '/account'} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4">
            {welcome ? 'Skip for now' : 'Cancel'}
          </Link>
          <Button size="lg" disabled={selected.length === 0 || save.isPending} onClick={() => save.mutate()}>
            Show my feed
          </Button>
        </footer>
      </section>

      {save.isPending && (
        <div role="status" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-foreground/90 px-6 backdrop-blur-sm text-center text-white">
          <LoaderIcon aria-hidden="true" className="size-10 animate-spin motion-reduce:animate-none" />
          <p className="text-3xl font-bold tracking-tight">Building your feed</p>
          <p className="text-lg text-white/85">Gathering {listNames(names)} work…</p>
        </div>
      )}
    </div>
  )
}

function listNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, 2).join(', ')} and more`
}

/** A topic with a real portfolio photo from that category; the icon stands in when there is none yet. */
function TopicTile({ category, on, onToggle }: { category: PublicCategory; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-lg border-2 bg-white text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        on ? 'border-brand' : 'border-border hover:border-foreground/40',
      )}
    >
      {category.thumbnail_url ? (
        <FadeImage src={category.thumbnail_url} alt="" loading="lazy" className="h-28 w-full bg-muted object-cover" failedClassName="aspect-auto" />
      ) : (
        <span className="flex h-28 items-center justify-center bg-brand-subtle">
          <CategoryIcon iconKey={category.icon_key} className="size-12 text-brand-strong" />
        </span>
      )}
      <span className="flex min-h-14 items-center justify-between gap-2 px-4 py-3">
        <span className="text-lg font-semibold">{category.name}</span>
        {on && (
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-white">
            <CheckIcon aria-hidden="true" className="size-4" />
            <span className="sr-only">Selected</span>
          </span>
        )}
      </span>
    </button>
  )
}

export default TopicsPage

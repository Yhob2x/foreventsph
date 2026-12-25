import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { AdminPage } from '@/components/admin/admin-page'
import { EmptyState } from '@/components/admin/list-states'
import { SpotlightSection } from '@/components/admin/spotlight-section'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonPhotos } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminBestOfKey, setCurated } from '@/lib/admin/review-api'
import { getBestOf } from '@/lib/public/best-of'
import { toast } from '@/lib/toast'

/**
 * Current "Best of foreventsPh" picks (WP-2.4), as the public sees them, newest pick first.
 * Photos are picked in Publication review. Picks of a supplier that is no longer public are not listed here.
 */
export function AdminBestOfPage() {
  usePageTitle('Best of foreventsPh')
  const client = useQueryClient()
  const picks = useInfiniteQuery({
    queryKey: adminBestOfKey,
    queryFn: ({ pageParam }) => getBestOf(pageParam, 48),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
  })
  const pick = useMutation({
    mutationFn: ({ id, curated }: { id: string; curated: boolean }) => setCurated(id, curated),
    onSuccess: (_, { id, curated }) => {
      if (curated) toast('Back in Best of foreventsPh.')
      else toast('Taken out of Best of foreventsPh.', { action: { label: 'Undo', onClick: () => pick.mutate({ id, curated: true }) } })
      void client.invalidateQueries({ queryKey: adminBestOfKey })
      void client.invalidateQueries({ queryKey: ['public-feed'] })
    },
  })
  const items = picks.data?.pages.flatMap((page) => page.data) ?? []

  return (
    <AdminPage
      title="Best of foreventsPh"
      intro={<>Photos the team picked for the Home page. Picks are never sold and never change the order of the work feed. Add photos from <Link href="/admin/publication-review" className="text-brand-strong underline">Publication review</Link>.</>}
    >
      {pick.isError && <FormAlert error={toApiError(pick.error)} />}
      {picks.isPending && <SkeletonPhotos label="Loading picks…" className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5" />}
      {picks.isError && <FormAlert error={toApiError(picks.error)} onRetry={() => void picks.refetch()} />}
      {picks.isSuccess && items.length === 0 && <EmptyState>No picks yet. Home shows no Best of row until there is one.</EmptyState>}
      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
          {items.map((item) => (
            <li key={item.id} className="text-sm">
              <div className="aspect-[4/3] overflow-hidden rounded bg-muted">
                <FadeImage src={item.image.url} alt={item.alt_text ?? item.caption ?? `Work by ${item.supplier.name}`} loading="lazy" decoding="async" className="size-full object-cover" />
              </div>
              <p className="mt-1.5 truncate font-medium">{item.supplier.name}</p>
              <p id={`pick-${item.id}`} className="truncate text-muted-foreground">{item.caption || 'No caption'}</p>
              <Button size="sm" variant="outline" className="mt-2 h-11 w-full md:h-8" aria-describedby={`pick-${item.id}`} disabled={pick.isPending} onClick={() => pick.mutate({ id: item.id, curated: false })}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {picks.hasNextPage && (
        <div><Button variant="outline" className="h-11" disabled={picks.isFetchingNextPage} onClick={() => void picks.fetchNextPage()}>{picks.isFetchingNextPage ? 'Loading…' : 'Load more'}</Button></div>
      )}
      {/* Best of is the work of the month and more; the spotlight picks suppliers (recognition audit R-3). Hidden until the picks above have their length, so it does not jump. */}
      <div hidden={picks.isPending} className="border-t border-border pt-8"><SpotlightSection /></div>
    </AdminPage>
  )
}

export default AdminBestOfPage

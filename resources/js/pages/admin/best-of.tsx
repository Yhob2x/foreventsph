import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminBestOfKey, setCurated } from '@/lib/admin/review-api'
import { getBestOf } from '@/lib/public/best-of'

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
  const remove = useMutation({
    mutationFn: (id: string) => setCurated(id, false),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: adminBestOfKey })
      void client.invalidateQueries({ queryKey: ['public-feed'] })
    },
  })
  const items = picks.data?.pages.flatMap((page) => page.data) ?? []

  return (
    <div className="grid gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Best of foreventsPh</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Photos the team picked for the Home page. Picks are never sold and never change the order of the work feed. Add photos from <Link href="/admin/publication-review" className="text-primary underline">Publication review</Link>.
        </p>
      </header>
      {remove.isError && <FormAlert error={toApiError(remove.error)} />}
      {picks.isPending && <p className="text-sm text-muted-foreground">Loading picks…</p>}
      {picks.isError && <FormAlert error={toApiError(picks.error)} onRetry={() => void picks.refetch()} />}
      {picks.isSuccess && items.length === 0 && <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No picks yet. Home shows no Best of row until there is one.</p>}
      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {items.map((item) => (
            <li key={item.id} className="text-sm">
              <div className="aspect-[4/3] overflow-hidden rounded bg-muted">
                <img src={item.image.url} alt={item.alt_text ?? item.caption ?? `Work by ${item.supplier.name}`} loading="lazy" decoding="async" className="size-full object-cover" />
              </div>
              <p className="mt-1 truncate font-medium">{item.supplier.name}</p>
              <p className="truncate text-xs text-muted-foreground">{item.caption || 'No caption'}</p>
              <Button size="sm" variant="outline" className="mt-2 w-full" disabled={remove.isPending} onClick={() => remove.mutate(item.id)}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {picks.hasNextPage && (
        <div><Button variant="outline" disabled={picks.isFetchingNextPage} onClick={() => void picks.fetchNextPage()}>Load more</Button></div>
      )}
    </div>
  )
}

export default AdminBestOfPage

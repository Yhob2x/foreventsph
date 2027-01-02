import { Link } from '@inertiajs/react'
import { useRef, useState } from 'react'
import { EmptyState } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { SupplierCard } from '@/components/public/supplier-card'
import { AccountLayout } from '@/components/public/account-layout'
import { CompareBox, CompareHint, MAX_COMPARE, SeeSideBySide, SupplierComparison } from '@/components/public/supplier-comparison'
import { Button } from '@/components/ui/button'
import { useFavorites } from '@/hooks/use-favorites'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { SkeletonSuppliers } from '@/components/skeletons'

/** The signed-in user's saved suppliers, newest first (M16, WP-2.2), and up to four of them side by side (WP-8.4). */
export function AccountSavedPage() {
  usePageTitle('Saved suppliers')
  const { data: me, isPending } = useMe()
  const { favorites, isLoading, error, refetch, toggle } = useFavorites()
  const [note, setNote] = useState('')
  const table = useRef<HTMLElement>(null)
  // Copied to the address, so they are still ticked after a look at a profile and Back.
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState(() => params.get('compare')?.split(',') ?? [])
  const available = favorites.flatMap((favorite) => (favorite.available ? [{ id: favorite.slug, supplier: favorite.supplier }] : []))
  const comparing = available.filter((row) => picked.includes(row.id)).slice(0, MAX_COMPARE)
  const pick = (slug: string) => {
    const slugs = comparing.map((row) => row.id)
    const next = slugs.includes(slug) ? slugs.filter((other) => other !== slug) : [...slugs, slug]
    setPicked(next)
    setParams(next.length > 0 ? { compare: next.join(',') } : {}, { replace: true })
  }

  if (!me && !isPending) return <MeStatus />

  return (
    <AccountLayout current="/account/saved">
      <h1 className="text-3xl font-semibold tracking-tight">Saved</h1>
      <p className="mt-2 text-muted-foreground">Suppliers you saved. Only you can see this list.</p>
      <p role="status" className="mt-2 text-sm text-destructive">{note}</p>
      {!me || isLoading ? (
        <div className="mt-8"><SkeletonSuppliers label="Loading your saved suppliers…" /></div>
      ) : error && favorites.length === 0 ? (
        <div className="mt-8"><FormAlert error={toApiError(error)} onRetry={refetch} /></div>
      ) : favorites.length === 0 ? (
        <div className="mt-8"><EmptyState action={<Button asChild className="h-11 px-6"><Link href="/?view=suppliers">Explore suppliers</Link></Button>}>You haven't saved any suppliers yet.</EmptyState></div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6">
        {comparing.length >= 2 && (
          <SupplierComparison ref={table} rows={comparing} level={2}
            before={[['Services', ({ supplier }) => supplier.categories.map((category) => category.name).join(', ') || 'Not stated']]}
            after={[['Serves', ({ supplier }) => supplier.service_areas.map((area) => area.name).join(', ') || 'Not stated']]} />
        )}
        {available.length > 1 && <CompareHint count={comparing.length} />}
        <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {favorites.map((favorite) =>
            favorite.available ? (
              <div key={favorite.slug} className="grid grid-rows-[1fr_auto]">
                <SupplierCard supplier={favorite.supplier} />
                {available.length > 1 && <CompareBox name={favorite.supplier.name} checked={comparing.some((row) => row.id === favorite.slug)} count={comparing.length} onChange={() => pick(favorite.slug)} />}
              </div>
            ) : (
              <div key={favorite.slug} className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-lg bg-muted p-4 text-center">
                <p className="font-semibold">No longer available</p>
                <p className="text-sm text-muted-foreground">This supplier is not listed on foreventsPh right now.</p>
                <Button
                  variant="outline"
                  className="h-11 px-6"
                  onClick={() => {
                    setNote('')
                    toggle(favorite.slug, () => setNote('Not removed. Try again.'))
                  }}
                >
                  Remove
                </Button>
              </div>
            ),
          )}
        </div>
        <SeeSideBySide count={comparing.length} table={table} />
        </div>
      )}
    </AccountLayout>
  )
}

export default AccountSavedPage

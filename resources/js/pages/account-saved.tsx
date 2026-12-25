import { Link } from '@inertiajs/react'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { SupplierCard } from '@/components/public/supplier-card'
import { AccountLayout } from '@/components/public/account-layout'
import { Button } from '@/components/ui/button'
import { useFavorites } from '@/hooks/use-favorites'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { SkeletonSuppliers } from '@/components/skeletons'

/** The signed-in user's saved suppliers, newest first (M16, WP-2.2). */
export function AccountSavedPage() {
  usePageTitle('Saved suppliers')
  const { data: me, isPending } = useMe()
  const { favorites, isLoading, error, refetch, toggle } = useFavorites()
  const [note, setNote] = useState('')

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
        <div className="mt-8 rounded-lg bg-muted p-8 text-center">
          <p>You haven't saved any suppliers yet.</p>
          <Button asChild className="mt-4 h-11 px-6"><Link href="/?view=suppliers">Explore suppliers</Link></Button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {favorites.map((favorite) =>
            favorite.available ? (
              <SupplierCard key={favorite.slug} supplier={favorite.supplier} />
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
      )}
    </AccountLayout>
  )
}

export default AccountSavedPage

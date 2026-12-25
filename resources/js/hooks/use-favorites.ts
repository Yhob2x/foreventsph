import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMe } from '@/hooks/use-me'
import { toast } from '@/lib/toast'
import { favoritesKey, listFavorites, removeFavorite, saveFavorite, type Favorite } from '@/lib/public/favorites'

/** The signed-in user's saved suppliers (WP-2.2). Empty and inert for guests. */
export function useFavorites() {
  const me = useMe()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: favoritesKey, queryFn: listFavorites, enabled: Boolean(me.data) })
  const favorites = query.data ?? []

  const mutation = useMutation({
    mutationKey: favoritesKey,
    mutationFn: ({ slug, save }: { slug: string; save: boolean }) => (save ? saveFavorite(slug) : removeFavorite(slug)),
    onMutate: async ({ slug, save }) => {
      await queryClient.cancelQueries({ queryKey: favoritesKey })
      const previous = queryClient.getQueryData<Favorite[]>(favoritesKey)
      queryClient.setQueryData<Favorite[]>(favoritesKey, (old = []) =>
        save ? [{ slug, saved_at: new Date().toISOString(), available: false }, ...old.filter((f) => f.slug !== slug)] : old.filter((f) => f.slug !== slug),
      )
      return { previous }
    },
    // The button already changed; this says where the saved supplier went, or offers a way back.
    onSuccess: (_data, { slug, save }) => {
      if (save) toast('Saved. Only you can see your list.', { action: { label: 'View saved', href: '/account/saved' } })
      else toast('Removed from Saved.', { action: { label: 'Undo', onClick: () => mutation.mutate({ slug, save: true }) } })
    },
    onError: (_error, { slug }, context) =>
      // Gone after sign-out: stays gone. Never loaded: only take back this one entry.
      queryClient.setQueryData<Favorite[]>(favoritesKey, (old) => old && (context?.previous ?? old.filter((f) => f.slug !== slug))),
    // Refetch only after the last overlapping save/unsave settles, so the button never flickers back.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: favoritesKey }) === 1) return queryClient.invalidateQueries({ queryKey: favoritesKey })
    },
  })

  const isSaved = (slug: string) => favorites.some((f) => f.slug === slug)

  return {
    favorites,
    isLoading: query.isLoading,
    error: query.data ? null : query.error,
    refetch: () => void query.refetch(),
    isSaved,
    /** `onError` lets the caller say so: the button itself only goes back to what it was. */
    toggle: (slug: string, onError?: () => void) => mutation.mutate({ slug, save: !isSaved(slug) }, { onError }),
    isPending: mutation.isPending,
  }
}

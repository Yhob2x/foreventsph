import { z } from 'zod'
import { api, ensureCsrfCookie, toApiError } from '@/lib/api'
import { supplierSchema } from '@/lib/public/discovery'

/** Mirrors App\Http\Controllers\Api\FavoriteController (WP-2.2). */
const favoriteSchema = z.union([
  z.object({ slug: z.string(), saved_at: z.string().nullable(), available: z.literal(true), supplier: supplierSchema }),
  z.object({ slug: z.string(), saved_at: z.string().nullable(), available: z.literal(false) }),
])

export type Favorite = z.infer<typeof favoriteSchema>

export const favoritesKey = ['me', 'favorites'] as const

export async function listFavorites(): Promise<Favorite[]> {
  try {
    return z.object({ data: z.array(favoriteSchema) }).parse((await api.get('/me/favorites')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function saveFavorite(slug: string): Promise<void> {
  try {
    await ensureCsrfCookie()
    await api.put(`/me/favorites/${encodeURIComponent(slug)}`)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function removeFavorite(slug: string): Promise<void> {
  try {
    await ensureCsrfCookie()
    await api.delete(`/me/favorites/${encodeURIComponent(slug)}`)
  } catch (error) {
    throw toApiError(error)
  }
}

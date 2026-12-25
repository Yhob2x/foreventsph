import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { supplierSchema } from '@/lib/public/discovery'

const featuredSchema = z.object({ data: z.array(z.object({ label: z.enum(['Featured', 'Sponsored']), place: z.string(), supplier: supplierSchema })) })
export type FeaturedSupplier = z.infer<typeof featuredSchema>['data'][number]

/** Labeled featured businesses for a supplier search (WP-4.4), apart from organic results. Own module so tests can stub it once. */
export async function getFeatured({ category, location, q, exact }: { category?: string; location?: string; q?: string; exact?: string }): Promise<FeaturedSupplier[]> {
  try {
    return featuredSchema.parse((await api.get('/featured', { params: { category: category || undefined, location: location || undefined, q: q || undefined, exact: (q && exact) || undefined } })).data).data.slice(0, 3)
  } catch (error) {
    throw toApiError(error)
  }
}

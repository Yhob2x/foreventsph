import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { cleanFilters, supplierSchema, type DiscoveryFilters } from '@/lib/public/discovery'

const featuredSchema = z.object({ data: z.array(z.object({ label: z.enum(['Featured', 'Sponsored']), place: z.string(), supplier: supplierSchema })) })
export type FeaturedSupplier = z.infer<typeof featuredSchema>['data'][number]

/** Labeled featured businesses for a supplier search (WP-4.4), apart from organic results. Own module so tests can stub it once. */
export async function getFeatured(filters: DiscoveryFilters): Promise<FeaturedSupplier[]> {
  try {
    return featuredSchema.parse((await api.get('/featured', { params: { ...cleanFilters(filters), sort: undefined, page: undefined, per_page: undefined } })).data).data.slice(0, 3)
  } catch (error) {
    throw toApiError(error)
  }
}

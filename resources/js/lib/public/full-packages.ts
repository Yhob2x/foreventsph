import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { collaboratorSchema } from '@/lib/public/discovery'

/** Mirrors App\Http\Controllers\Api\Public\FullPackageController (WP-8.2). */
const fullPackageSchema = z.object({
  id: z.string(),
  name: z.string(),
  event_type: z.object({ slug: z.string(), name: z.string() }),
  price_type: z.string(),
  price_from: z.string().nullable(),
  price_to: z.string().nullable(),
  price_basis: z.string().nullable().default(null),
  min_guests: z.number().nullable(),
  max_guests: z.number().nullable(),
  inclusions: z.array(z.string()),
  cover: z.object({ url: z.string().nullable(), srcset: z.string().nullable(), alt_text: z.string().nullable() }),
  supplier: z.object({ slug: z.string(), name: z.string(), logo_url: z.string().nullable(), town: z.string().nullable() }),
  team: z.array(collaboratorSchema),
})
const pageSchema = z.object({ data: z.array(fullPackageSchema), meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }) })

export type FullPackage = z.infer<typeof fullPackageSchema>
export type FullPackageFilters = { event_type?: string; location?: string; max_price?: string; guests?: string; page?: number }

export const fullPackagesKey = (filters: FullPackageFilters) => ['full-packages', filters] as const

export async function listFullPackages(filters: FullPackageFilters) {
  try {
    return pageSchema.parse((await api.get('/full-packages', { params: filters })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** The package on its supplier's profile, opened. */
export const fullPackageUrl = (item: FullPackage) => `/suppliers/${item.supplier.slug}?tab=services&package=${item.id}`

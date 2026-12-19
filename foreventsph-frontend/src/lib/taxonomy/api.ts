import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const adminCategorySchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  icon_key: z.string().nullable(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
  supplier_count: z.number().int(),
  updated_at: z.string().nullable(),
})

const adminEventTypeSchema = z.object({
  slug: z.string(),
  name: z.string(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
  supplier_count: z.number().int(),
  updated_at: z.string().nullable(),
})

const locationTypeSchema = z.enum(['region', 'province', 'city', 'municipality', 'barangay'])

const adminLocationSchema = z.object({
  slug: z.string(),
  name: z.string(),
  type: locationTypeSchema,
  psgc_code: z.string().nullable(),
  psgc_release: z.string().nullable(),
  parent: z.object({ slug: z.string(), name: z.string() }).nullable(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
  supplier_count: z.number().int(),
  updated_at: z.string().nullable(),
})

export type AdminCategory = z.infer<typeof adminCategorySchema>
export type AdminEventType = z.infer<typeof adminEventTypeSchema>
export type AdminLocation = z.infer<typeof adminLocationSchema>
export type LocationType = z.infer<typeof locationTypeSchema>

export type TaxonomyKind = 'categories' | 'event-types'

export type TaxonomyInput = {
  name?: string
  slug?: string | null
  description?: string | null
  icon_key?: string | null
  is_active?: boolean
  sort_order?: number
}

const schemas = { categories: adminCategorySchema, 'event-types': adminEventTypeSchema } as const

export const adminTaxonomyKey = (kind: TaxonomyKind | 'locations') => ['admin', 'taxonomy', kind] as const

async function request<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse((await run()).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export function listTaxonomy(kind: 'categories'): Promise<AdminCategory[]>
export function listTaxonomy(kind: 'event-types'): Promise<AdminEventType[]>
export async function listTaxonomy(kind: TaxonomyKind) {
  const schema = schemas[kind] as z.ZodType<AdminCategory | AdminEventType>
  return (await request(() => api.get(`/admin/${kind}`), z.object({ data: z.array(schema) }))).data
}

export async function createTaxonomy(kind: TaxonomyKind, input: TaxonomyInput) {
  const schema = schemas[kind] as z.ZodType<AdminCategory | AdminEventType>
  return (await request(() => api.post(`/admin/${kind}`, input), z.object({ data: schema }))).data
}

export async function updateTaxonomy(kind: TaxonomyKind, slug: string, input: TaxonomyInput) {
  const schema = schemas[kind] as z.ZodType<AdminCategory | AdminEventType>
  return (await request(() => api.patch(`/admin/${kind}/${encodeURIComponent(slug)}`, input), z.object({ data: schema }))).data
}

export async function deleteTaxonomy(kind: TaxonomyKind, slug: string): Promise<void> {
  try {
    await api.delete(`/admin/${kind}/${encodeURIComponent(slug)}`)
  } catch (error) {
    throw toApiError(error)
  }
}

export type LocationFilters = { type?: LocationType; active?: '1' | '0'; q?: string }

export async function listAdminLocations(filters: LocationFilters): Promise<AdminLocation[]> {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''))
  return (await request(() => api.get('/admin/locations', { params }), z.object({ data: z.array(adminLocationSchema) }))).data
}

export async function updateAdminLocation(slug: string, input: { is_active?: boolean; sort_order?: number }) {
  return (
    await request(
      () => api.patch(`/admin/locations/${encodeURIComponent(slug)}`, input),
      z.object({ data: adminLocationSchema }),
    )
  ).data
}

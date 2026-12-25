import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const adminCategorySchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  icon_key: z.string().nullable(),
  presentation: z.enum(['gallery', 'menu', 'venue', 'catalog', 'performer']).default('gallery'),
  is_active: z.boolean(),
  sort_order: z.number().int(),
  supplier_count: z.number().int(),
  // Published suppliers with no other active category: hiding this takes them offline.
  offline_if_hidden_count: z.number().int().default(0),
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
  // Published suppliers with no other active place: hiding this takes them offline.
  offline_if_hidden_count: z.number().int().default(0),
  updated_at: z.string().nullable(),
})

export type AdminCategory = z.infer<typeof adminCategorySchema>
export type AdminEventType = z.infer<typeof adminEventTypeSchema>
export type AdminLocation = z.infer<typeof adminLocationSchema>
export type LocationType = z.infer<typeof locationTypeSchema>

export type TaxonomyKind = 'categories' | 'event-types'

/** Profile emphasis of a category (WP-2.12, §7); the supplier's primary category decides it. */
export const PRESENTATIONS = [
  ['gallery', 'Gallery (work first)'],
  ['menu', 'Menu (menus and packages first)'],
  ['venue', 'Venue (work first, capacity and address)'],
  ['catalog', 'Catalog (catalog first)'],
  ['performer', 'Performer (videos and photos first)'],
] as const
export type CategoryPresentation = (typeof PRESENTATIONS)[number][0]

export type TaxonomyInput = {
  name?: string
  slug?: string | null
  description?: string | null
  icon_key?: string | null
  presentation?: CategoryPresentation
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

export async function updateAdminLocation(slug: string, input: { is_active?: boolean; sort_order?: number; reason?: string; costs_confirmed?: boolean; gate_confirmed?: boolean }) {
  return (
    await request(
      () => api.patch(`/admin/locations/${encodeURIComponent(slug)}`, input),
      z.object({ data: adminLocationSchema }),
    )
  ).data
}

const checkSchema = z.object({ value: z.number().int(), needed: z.number().int(), met: z.boolean() })
/** Mirrors App\Services\Analytics\TownReadiness (WP-5.5). */
const readinessSchema = z.object({
  gate: z.object({
    met: z.boolean(), businesses: checkSchema, services: checkSchema, inquiries_needed: z.number().int(), response_rate_needed: z.number(),
    months: z.array(z.object({ month: z.string(), inquiries: z.number().int(), response_rate: z.number().nullable(), met: z.boolean() })),
  }),
  demand: z.array(z.object({ slug: z.string(), name: z.string(), searches: z.number().int() })),
})
export type TownReadiness = z.infer<typeof readinessSchema>
export const townReadinessKey = ['admin', 'town-readiness'] as const
export async function getTownReadiness(): Promise<TownReadiness> {
  return (await request(() => api.get('/admin/locations/readiness'), z.object({ data: readinessSchema }))).data
}

// ---------- category details (WP-2.12) ----------

const adminOptionSchema = z.object({
  id: z.number().int(), key: z.string(), label: z.string(), is_active: z.boolean(), sort_order: z.number().int(), used_count: z.number().int(),
})
const adminAttributeSchema = z.object({
  id: z.number().int(),
  key: z.string(),
  label: z.string(),
  scope: z.enum(['supplier', 'album', 'service', 'package']),
  value_type: z.enum(['single', 'multi', 'integer', 'boolean', 'text']),
  unit: z.string().nullable(),
  is_filterable: z.boolean(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
  used_count: z.number().int(),
  options: z.array(adminOptionSchema),
})

export type AdminAttribute = z.infer<typeof adminAttributeSchema>
export type AdminAttributeOption = z.infer<typeof adminOptionSchema>
export type AttributeInput = Partial<{ key: string | null; label: string; scope: AdminAttribute['scope']; value_type: AdminAttribute['value_type']; unit: string | null; is_filterable: boolean; is_active: boolean; sort_order: number }>
export type OptionInput = Partial<{ key: string | null; label: string; is_active: boolean; sort_order: number }>

export const adminAttributesKey = (category: string) => ['admin', 'taxonomy', 'categories', category, 'attributes'] as const
const attributesUrl = (category: string) => `/admin/categories/${encodeURIComponent(category)}/attributes`

export async function listAttributes(category: string): Promise<AdminAttribute[]> {
  return (await request(() => api.get(attributesUrl(category)), z.object({ data: z.array(adminAttributeSchema) }))).data
}
export async function createAttribute(category: string, input: AttributeInput) {
  return (await request(() => api.post(attributesUrl(category), input), z.object({ data: adminAttributeSchema }))).data
}
export async function updateAttribute(category: string, id: number, input: AttributeInput) {
  return (await request(() => api.patch(`${attributesUrl(category)}/${id}`, input), z.object({ data: adminAttributeSchema }))).data
}
export async function createOption(category: string, attributeId: number, input: OptionInput) {
  return (await request(() => api.post(`${attributesUrl(category)}/${attributeId}/options`, input), z.object({ data: adminOptionSchema }))).data
}
export async function updateOption(category: string, attributeId: number, optionId: number, input: OptionInput) {
  return (await request(() => api.patch(`${attributesUrl(category)}/${attributeId}/options/${optionId}`, input), z.object({ data: adminOptionSchema }))).data
}

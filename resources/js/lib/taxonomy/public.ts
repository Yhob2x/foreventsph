import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const categorySchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  icon_key: z.string().nullable(),
  published_supplier_count: z.number().int(),
  /** Small version of the photo the feed shows first in this category. */
  thumbnail_url: z.string().nullable().optional(),
})
const eventTypeSchema = z.object({ slug: z.string(), name: z.string() })
const locationSchema = z.object({
  slug: z.string(),
  name: z.string(),
  type: z.enum(['region', 'province', 'city', 'municipality', 'barangay']),
  psgc_code: z.string().nullable(),
  parent: z.object({ slug: z.string(), name: z.string() }).nullable().optional(),
})

export type PublicCategory = z.infer<typeof categorySchema>
export type PublicEventType = z.infer<typeof eventTypeSchema>
export type PublicLocation = z.infer<typeof locationSchema>

async function list<T>(path: string, schema: z.ZodType<T>): Promise<T[]> {
  try {
    return z.object({ data: z.array(schema) }).parse((await api.get(path)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const publicTaxonomyKeys = {
  categories: ['taxonomy', 'categories'] as const,
  eventTypes: ['taxonomy', 'event-types'] as const,
  locations: ['taxonomy', 'locations'] as const,
}

export const listCategories = () => list('/categories', categorySchema)
export const listEventTypes = () => list('/event-types', eventTypeSchema)
export const listLocations = () => list('/locations', locationSchema)

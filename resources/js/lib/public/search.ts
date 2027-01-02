import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { cleanFilters, supplierSchema, type DiscoveryFilters } from '@/lib/public/discovery'

const linkSchema = z.object({ slug: z.string(), name: z.string() })
const suggestionsSchema = z.object({
  terms: z.array(z.string()),
  categories: z.array(linkSchema),
  suppliers: z.array(linkSchema.extend({ category: z.string().nullable(), location: z.string().nullable(), logo_url: z.string().nullable() })),
  popular: z.array(z.string()),
})
const alternativesSchema = z.object({
  /** What was left out to find these suppliers (`photos`: nothing, they match but no photo does); null when that found nobody either. */
  relaxed: z.enum(['photos', 'availability', 'location', 'filters']).nullable(),
  // PHP sends an empty object as [].
  query: z.union([z.record(z.string(), z.string()), z.array(z.never()).transform(() => ({}))]),
  total: z.number().int().nonnegative(),
  suppliers: z.array(supplierSchema),
  related_categories: z.array(linkSchema),
})
export type SearchSuggestions = z.infer<typeof suggestionsSchema>
export type SearchAlternatives = z.infer<typeof alternativesSchema>

/** While typing (WP-9.8); without text, the popular searches. `signal` drops the answer to text that has changed since. */
export async function getSuggestions(q: string, signal?: AbortSignal): Promise<SearchSuggestions> {
  try {
    return z.object({ data: suggestionsSchema }).parse((await api.get('/search/suggestions', { params: { q: q || undefined }, signal })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

/** For a search without results: the same one, wider. */
export async function getAlternatives(filters: DiscoveryFilters): Promise<SearchAlternatives> {
  try {
    const { page: _page, per_page: _perPage, sort: _sort, ...params } = cleanFilters(filters)
    return z.object({ data: alternativesSchema }).parse((await api.get('/search/alternatives', { params })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

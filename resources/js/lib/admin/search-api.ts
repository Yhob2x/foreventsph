import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const count = z.number().int().nonnegative()
const ratioSchema = z.object({ value: z.number().nullable(), numerator: count, denominator: count })
const rankedSchema = z.array(z.object({ label: z.string(), searches: count }))

/** Mirrors App\Http\Controllers\Api\Admin\SearchInsightsController (WP-9.8). */
const insightsSchema = z.object({
  days: count, from: z.string(), to: z.string(),
  searches: count, with_results: count, profile_visits: count, inquiries: count,
  zero_result_rate: ratioSchema, corrected_rate: ratioSchema, click_rate: ratioSchema, inquiry_rate: ratioSchema,
  speed: z.object({ average_ms: count.nullable(), p95_ms: count.nullable() }),
  popular_terms: z.array(z.object({ label: z.string(), searches: count, clicked: count, inquired: count })),
  zero_result_terms: rankedSchema,
  corrections: z.array(z.object({ label: z.string(), corrected: z.string(), searches: count })),
  trending_terms: z.array(z.object({ label: z.string(), searches: count, before: count })),
  categories: rankedSchema,
  locations: rankedSchema,
})
export type SearchInsights = z.infer<typeof insightsSchema>
export type SearchInsightsDays = 7 | 30 | 90
export const searchInsightsKey = ['admin', 'search-insights'] as const

export async function getSearchInsights(days: SearchInsightsDays): Promise<SearchInsights> {
  try {
    return z.object({ data: insightsSchema }).parse((await api.get('/admin/search-insights', { params: { days } })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const TERM_KINDS = [['synonym', 'Also means'], ['alias', 'Read as'], ['correction', 'Misspelling of']] as const
export type SearchTermKind = (typeof TERM_KINDS)[number][0]
const termSchema = z.object({ id: z.number().int(), kind: z.enum(['synonym', 'alias', 'correction']), phrase: z.string(), means: z.string(), is_active: z.boolean() })
const termPageSchema = z.object({ data: z.array(termSchema), meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }) })
export type SearchTerm = z.infer<typeof termSchema>
export type SearchTermInput = Omit<SearchTerm, 'id'>
export const searchTermsKey = ['admin', 'search-terms'] as const

export async function listSearchTerms(filters: { q?: string; kind?: string }, page: number) {
  try {
    return termPageSchema.parse((await api.get('/admin/search-terms', { params: { q: filters.q || undefined, kind: filters.kind || undefined, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Adds an entry, or changes the one with this id. */
export async function saveSearchTerm(id: number | null, input: Partial<SearchTermInput>): Promise<void> {
  try {
    await (id === null ? api.post('/admin/search-terms', input) : api.patch(`/admin/search-terms/${id}`, input))
  } catch (error) {
    throw toApiError(error)
  }
}

export async function deleteSearchTerm(id: number): Promise<void> {
  try {
    await api.delete(`/admin/search-terms/${id}`)
  } catch (error) {
    throw toApiError(error)
  }
}

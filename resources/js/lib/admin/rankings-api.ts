import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const supplierSchema = z.object({ id: z.string(), slug: z.string(), name: z.string(), excluded_at: z.string().nullable() })
const reviewSchema = z.object({
  flags: z.array(z.object({
    id: z.number().int(), flagged_at: z.string().nullable(), week: z.string().nullable(),
    counted_this_week: z.number().nullable(), previous_weekly_average: z.number().nullable(), supplier: supplierSchema,
  })),
  excluded: z.array(supplierSchema.extend({ reason: z.string().nullable() })),
})

export type RankingReview = z.infer<typeof reviewSchema>
export const rankingReviewKey = ['admin', 'rankings'] as const

async function call(promise: Promise<{ data: unknown }>): Promise<RankingReview> {
  try { return z.object({ data: reviewSchema }).parse((await promise).data).data } catch (error) { throw toApiError(error) }
}

export const getRankingReview = () => call(api.get('/admin/rankings'))
export const excludeFromRankings = (slug: string, reason: string) => call(api.post('/admin/rankings/exclusions', { slug, reason }))
export const restoreToRankings = (id: string, reason: string) => call(api.delete(`/admin/rankings/exclusions/${encodeURIComponent(id)}`, { data: { reason } }))

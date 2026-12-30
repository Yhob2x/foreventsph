import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const count = z.number().int().nonnegative()
const nullableNumber = z.number().nullable()
/** A share: `value` is null when the denominator is 0 ("Not enough data"). */
const ratioSchema = z.object({ value: nullableNumber, numerator: count, denominator: count })
const medianSchema = z.object({ value: nullableNumber, sample: count })
const rankedSchema = z.array(z.object({ label: z.string(), searches: count }))

/** Mirrors App\Http\Controllers\Api\Admin\KpiController (WP-3.5, MASTER_BLUEPRINT §20). */
const kpiSchema = z.object({
  days: z.number().int(),
  from: z.string(),
  to: z.string(),
  supply: z.object({
    published: count,
    without_facebook_page: z.object({ count, not_submitted: count }),
    by_category_area: z.array(z.object({ category: z.string(), area: z.string().nullable(), suppliers: count })),
    verified_share: ratioSchema,
    median_completeness: medianSchema,
    median_days_to_publication: medianSchema,
  }),
  demand: z.object({
    inquiries: count,
    event_requests: count,
    by_month: z.array(z.object({ month: z.string(), inquiries: count, event_requests: count })),
    matched_suppliers_per_request: z.object({ value: nullableNumber, requests: count }),
    response_rate: ratioSchema.extend({ min_sample: count }),
    median_first_response_hours: medianSchema,
    proposal_acceptance: ratioSchema,
    self_reported_bookings: count,
    spam_rate: ratioSchema,
    profile_to_inquiry: ratioSchema,
  }),
  growth: z.object({
    new_customers: count,
    new_suppliers: count,
    funnel: z.object({ created: count, submitted: count, published: count, verified: count }),
    paying_now: count,
    trials_now: count,
    trials_started: count,
    trial_conversion: ratioSchema,
    churn: ratioSchema,
  }),
  discovery: z.object({
    searches: count,
    zero_result_searches: count,
    top_terms: rankedSchema,
    top_categories: rankedSchema,
    top_locations: rankedSchema,
    most_viewed_suppliers: z.array(z.object({ name: z.string(), slug: z.string(), views: count })),
    share_visits: count.default(0),
  }),
})

export type AdminKpis = z.infer<typeof kpiSchema>
export const adminKpisKey = ['admin', 'kpis'] as const

export async function getKpis(days: 30 | 90): Promise<AdminKpis> {
  try {
    return z.object({ data: kpiSchema }).parse((await api.get('/admin/kpis', { params: { days } })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

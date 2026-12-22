import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const count = z.number().int().nonnegative()
const periodSchema = z.object({
  profile_views: count,
  photo_views: count,
  contact_clicks: count,
  inquiries: z.object({ total: count, new: count, viewed: count, responded: count, closed: count }),
  // Lead and proposal events in the period (WP-3.5).
  leads: z.object({ received: count, viewed: count, declined: count, proposals_sent: count, proposals_accepted: count, contact_shares: count }),
})
const statsSchema = z.object({
  days: z.number().int(),
  current: periodSchema,
  previous: periodSchema,
  saves: count,
  appreciations: count,
  // Null until the sample reaches the minimum (BR-275); refreshed nightly.
  response_rate: z.object({ rate: z.number().min(0).max(1), sample: count, days: z.number().int() }).nullable(),
})

export type SupplierStats = z.infer<typeof statsSchema>

/** Dashboard numbers for one business (WP-2.8): the last `days` days and the period before. */
export async function getSupplierStats(id: string, days = 30): Promise<SupplierStats> {
  try {
    const response = await api.get(`/supplier/businesses/${encodeURIComponent(id)}/stats`, { params: { days } })
    return z.object({ data: statsSchema }).parse(response.data).data
  } catch (error) {
    throw toApiError(error)
  }
}

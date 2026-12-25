import { z } from 'zod'
import { api, API_BASE, toApiError } from '@/lib/api'

const count = z.number().int().nonnegative()
/** `previous` is null when recording does not reach back that far. */
const change = z.object({ current: count, previous: count.nullable() })
const row = z.object({ name: z.string(), businesses: count, searches: count, inquiries: count, requests: count })

/** Mirrors App\Services\Analytics\MarketReport (WP-5.4). */
const reportSchema = z.object({
  days: count, from: z.string(), to: z.string(),
  changes: z.object({ searches: change, profile_views: change, inquiries: change, event_requests: change, offers_sent: change, businesses_published: change }),
  journey: z.object({ made: count, reached_a_business: count, got_an_offer: count, accepted_an_offer: count, shared_contact_details: count }),
  services: z.array(row),
  towns: z.array(row),
})
export type MarketReport = z.infer<typeof reportSchema>
export type MarketRow = z.infer<typeof row>
export const marketReportKey = ['admin', 'market-report'] as const
export const marketCsvUrl = (days: 30 | 90) => `${API_BASE}/admin/market-report.csv?days=${days}`

export async function getMarketReport(days: 30 | 90): Promise<MarketReport> {
  try {
    return z.object({ data: reportSchema }).parse((await api.get('/admin/market-report', { params: { days } })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

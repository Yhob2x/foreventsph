import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const count = z.number().int().nonnegative()
const periodSchema = z.object({
  profile_views: count,
  photo_views: count,
  contact_clicks: count,
  inquiries: z.object({ total: count, new: count, viewed: count, responded: count, closed: count }),
})
const statsSchema = z.object({ days: z.number().int(), current: periodSchema, previous: periodSchema, saves: count, appreciations: count })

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

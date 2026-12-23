import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const pointsSchema = z.object({
  total: z.number().int(),
  this_week: z.number().int(),
  current_streak: z.number().int(),
  best_streak: z.number().int(),
  recent: z.array(z.object({ kind: z.string(), description: z.string(), points: z.number().int(), occurred_at: z.string() })),
})

export type SupplierPoints = z.infer<typeof pointsSchema>

export const pointsKey = (id: string) => ['supplier', 'businesses', id, 'points'] as const

/** Private points and weekly streak for one business (owner decision 2026-12-24); members only. */
export async function getPoints(id: string): Promise<SupplierPoints> {
  try {
    const response = await api.get(`/supplier/businesses/${encodeURIComponent(id)}/points`)
    return z.object({ data: pointsSchema }).parse(response.data).data
  } catch (error) {
    throw toApiError(error)
  }
}

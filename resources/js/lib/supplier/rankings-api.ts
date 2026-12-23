import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const placeSchema = z.object({
  list: z.enum(['top', 'rising', 'most-viewed', 'most-engaged']),
  rank: z.number().int(),
  title: z.string(),
  url: z.string(),
  share_url: z.string(),
  image_url: z.string(),
  square_image_url: z.string(),
})
const rankingsSchema = z.object({
  places: z.array(placeSchema),
  lists: z.array(z.object({ key: z.string(), title: z.string(), rules: z.array(z.string()) })),
  open_inquiries: z.number().int(),
})

export type SupplierRankings = z.infer<typeof rankingsSchema>
export type RankPlace = z.infer<typeof placeSchema>

export const supplierRankingsKey = (id: string) => ['supplier', 'businesses', id, 'rankings'] as const

/** Public ranks one business holds now (owner request 2026-12-24); members only. */
export async function getSupplierRankings(id: string): Promise<SupplierRankings> {
  try {
    const response = await api.get(`/supplier/businesses/${encodeURIComponent(id)}/rankings`)
    return z.object({ data: rankingsSchema }).parse(response.data).data
  } catch (error) {
    throw toApiError(error)
  }
}

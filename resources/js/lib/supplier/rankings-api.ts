import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const placeSchema = z.object({
  list: z.enum(['top', 'rising', 'most-viewed', 'most-engaged']),
  rank: z.number().int(),
  title: z.string(),
  /** Dated: "Last 90 days, as of 24 Dec 2026". */
  period: z.string(),
  url: z.string(),
  share_url: z.string(),
  image_url: z.string(),
  square_image_url: z.string(),
  /** Website badge: the SVG (404 once the rank is gone) and the link it opens. */
  badge: z.object({ image_url: z.string(), link_url: z.string() }),
})
const rankingsSchema = z.object({
  places: z.array(placeSchema),
  lists: z.array(z.object({ key: z.string(), title: z.string(), rules: z.array(z.string()) })),
  open_inquiries: z.number().int(),
  /** Visits through the supplier's shared links in the last 30 days; private. */
  share_visits_30d: z.number().int().nonnegative(),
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

/** The HTML a supplier pastes on their own website: the dated badge, linking back through a counted share link. */
export function badgeSnippet(place: RankPlace) {
  const alt = `#${place.rank} in ${place.title} on foreventsPh`.replace(/"/g, '&quot;')
  return `<a href="${place.badge.link_url.replace(/&/g, '&amp;')}"><img src="${place.badge.image_url}" alt="${alt}" height="52"></a>`
}

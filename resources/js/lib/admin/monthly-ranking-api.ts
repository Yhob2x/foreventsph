import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** One place in "Best of the month"; mirrors MonthlyRankingService::present(). Real counts only. */
export const rankingEntrySchema = z.object({
  rank: z.number().int(),
  id: z.string(),
  caption: z.string().nullable(),
  alt_text: z.string().nullable(),
  image: z.object({ url: z.string().nullable(), width: z.number().nullable(), height: z.number().nullable() }),
  appreciations: z.number().int().nonnegative(),
  supplier: z.object({ slug: z.string(), name: z.string(), category: z.string().nullable() }),
})
const rankingSchema = z.object({
  month: z.string(),
  title: z.string(),
  label: z.string(),
  status: z.enum(['draft', 'published']),
  published_at: z.string().nullable(),
  month_ended: z.boolean(),
  entries: z.array(rankingEntrySchema),
  excluded: z.array(z.object({ id: z.string(), caption: z.string().nullable(), supplier: z.string().nullable() })),
  public_url: z.string().nullable(),
  image_url: z.string().nullable(),
  square_image_url: z.string().nullable(),
})
export type RankingEntry = z.infer<typeof rankingEntrySchema>
export type MonthlyRanking = z.infer<typeof rankingSchema>

export const monthlyRankingKey = (month: string) => ['admin', 'monthly-ranking', month] as const

async function call(promise: Promise<{ data: unknown }>): Promise<MonthlyRanking> {
  try { return z.object({ data: rankingSchema }).parse((await promise).data).data } catch (error) { throw toApiError(error) }
}

const base = (month: string) => '/admin/monthly-rankings/' + encodeURIComponent(month)

export const getMonthlyRanking = (month: string) => call(api.get(base(month)))
export const setExcluded = (month: string, itemId: string, excluded: boolean) => {
  const url = `${base(month)}/items/${encodeURIComponent(itemId)}/exclude`
  return call(excluded ? api.post(url) : api.delete(url))
}
export const publishRanking = (month: string, publish: boolean) => call(api.post(`${base(month)}/${publish ? 'publish' : 'unpublish'}`))

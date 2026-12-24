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
/** The top three suppliers of one category; only categories with enough suppliers are sent. */
const categoryListSchema = z.object({ slug: z.string(), name: z.string(), entries: z.array(rankingEntrySchema) })
const rankingSchema = z.object({
  month: z.string(),
  title: z.string(),
  label: z.string(),
  status: z.enum(['draft', 'published']),
  published_at: z.string().nullable(),
  month_ended: z.boolean(),
  entries: z.array(rankingEntrySchema),
  categories: z.array(categoryListSchema),
  excluded: z.array(z.object({ id: z.string(), caption: z.string().nullable(), supplier: z.string().nullable() })),
  public_url: z.string().nullable(),
  share_url: z.string().nullable(),
  image_url: z.string().nullable(),
  square_image_url: z.string().nullable(),
})
export type RankingEntry = z.infer<typeof rankingEntrySchema>
export type CategoryList = z.infer<typeof categoryListSchema>
export type MonthlyRanking = z.infer<typeof rankingSchema>

export const monthlyRankingKey = (month: string) => ['admin', 'monthly-ranking', month] as const

async function call(promise: Promise<{ data: unknown }>): Promise<MonthlyRanking> {
  try { return z.object({ data: rankingSchema }).parse((await promise).data).data } catch (error) { throw toApiError(error) }
}

const base = (month: string) => '/admin/monthly-rankings/' + encodeURIComponent(month)

export const getMonthlyRanking = (month: string) => call(api.get(base(month)))

/** Monthly recap kit: pictures and a caption with real names and links. Nothing is posted automatically. */
const recapSchema = z.object({
  month: z.string(),
  best_of: z.object({
    title: z.string(), share_url: z.string(), image_url: z.string(), square_image_url: z.string(),
    entries: z.array(z.object({ rank: z.number().int(), name: z.string(), url: z.string() })),
  }).nullable(),
  leaders: z.array(z.object({
    list: z.string(), title: z.string(), period: z.string(), name: z.string(), share_url: z.string(), image_url: z.string(), square_image_url: z.string(),
  })),
  caption: z.string(),
})
export type MonthlyRecap = z.infer<typeof recapSchema>
export const monthlyRecapKey = (month: string) => ['admin', 'monthly-recap', month] as const
export async function getMonthlyRecap(month: string): Promise<MonthlyRecap> {
  try { return z.object({ data: recapSchema }).parse((await api.get(`${base(month)}/recap`)).data).data } catch (error) { throw toApiError(error) }
}
const excludeUrl = (month: string, itemId: string) => `${base(month)}/items/${encodeURIComponent(itemId)}/exclude`
/** The supplier reads the reason. */
export const leaveOut = (month: string, itemId: string, reason: string) => call(api.post(excludeUrl(month, itemId), { reason }))
export const restoreWork = (month: string, itemId: string) => call(api.delete(excludeUrl(month, itemId)))
export const publishRanking = (month: string) => call(api.post(`${base(month)}/publish`))
/** Every supplier on the list reads the reason. */
export const unpublishRanking = (month: string, reason: string) => call(api.post(`${base(month)}/unpublish`, { reason }))

import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Public\PortfolioFeedController (WP-1.15). */
const feedItemSchema = z.object({
  id: z.string().length(26),
  caption: z.string().nullable(),
  alt_text: z.string().nullable(),
  image: z.object({ url: z.string(), width: z.number().nullable(), height: z.number().nullable(), large_url: z.string() }),
  supplier: z.object({
    slug: z.string(),
    name: z.string(),
    category: z.object({ slug: z.string(), name: z.string() }).nullable(),
  }),
})
const feedPageSchema = z.object({
  data: z.array(feedItemSchema),
  meta: z.object({ next_cursor: z.string().nullable(), per_page: z.number() }),
})

export type FeedItem = z.infer<typeof feedItemSchema>
export type FeedPage = z.infer<typeof feedPageSchema>

export const feedKey = (category: string) => ['public-feed', category] as const

export async function getFeed(category: string, cursor: string | null): Promise<FeedPage> {
  try {
    const params = { category: category || undefined, cursor: cursor ?? undefined, per_page: 24 }
    return feedPageSchema.parse((await api.get('/portfolio', { params })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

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

/** `followed`: the signed-in user's interests, for the "For you" feed (WP-2.1). */
export const feedKey = (category: string, followed: string[] = []) => ['public-feed', category, followed.join(',')] as const

export async function getFeed(
  category: string,
  cursor: string | null,
  { followed = [], perPage = 24, excludeSupplier }: { followed?: string[]; perPage?: number; excludeSupplier?: string } = {},
): Promise<FeedPage> {
  try {
    const params = {
      category: category || undefined,
      categories: !category && followed.length ? followed.join(',') : undefined,
      exclude_supplier: excludeSupplier,
      cursor: cursor ?? undefined,
      per_page: perPage,
    }
    return feedPageSchema.parse((await api.get('/portfolio', { params })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { collaboratorSchema, searchInfoSchema } from '@/lib/public/discovery'

/** Mirrors App\Http\Controllers\Api\Public\PortfolioFeedController (WP-1.15; counts WP-2.3). */
const feedItemSchema = z.object({
  id: z.string().length(26),
  caption: z.string().nullable(),
  alt_text: z.string().nullable(),
  image: z.object({ url: z.string(), width: z.number().nullable(), height: z.number().nullable(), large_url: z.string(), srcset: z.string().nullable().optional() }),
  // Real counts, display only (WP-2.3).
  appreciations: z.number().int().nonnegative().default(0),
  views: z.number().int().nonnegative().default(0),
  appreciated: z.boolean().default(false),
  album: z.object({ id: z.string().optional(), title: z.string() }).nullable().optional(),
  // How many photos the card stands for: an album is one card (owner 2026-12-30), and its counts are added up.
  photos: z.number().int().positive().optional(),
  // Accepted credits on the photo's album (WP-2.17).
  collaborators: z.array(collaboratorSchema).optional(),
  supplier: z.object({
    slug: z.string(),
    name: z.string(),
    logo_url: z.string().url().nullable().default(null),
    category: z.object({ slug: z.string(), name: z.string() }).nullable(),
  }),
})
const feedPageSchema = z.object({
  data: z.array(feedItemSchema),
  meta: z.object({ next_cursor: z.string().nullable(), per_page: z.number(), search: searchInfoSchema.optional() }),
})

export type FeedItem = z.infer<typeof feedItemSchema>
export type FeedPage = z.infer<typeof feedPageSchema>

/** All loaded pages as one list. A photo published while someone scrolls can move an earlier one onto the next page, so repeats are dropped. */
export const feedItems = (pages: FeedPage[] = []): FeedItem[] =>
  [...new Map(pages.flatMap((page) => page.data).map((item) => [item.id, item])).values()]

/** The album this card opens; null for a card that is one photo. */
export const cardAlbum = (item: FeedItem) => ((item.photos ?? 1) > 1 && item.album?.id ? { id: item.album.id, title: item.album.title } : null)

/** Home search and Filter panel (WP-2.2b): a photo matches when its supplier matches. */
export type FeedFilters = { q?: string; exact?: string; packages?: string; location?: string; event?: string; date?: string; availability?: string; min_price?: string; max_price?: string; verified?: string; guests?: string; attr?: string; sort?: WorkSort }

/** Work tab order a visitor may choose; newest first when unset (owner decision 2026-12-21). */
export type WorkSort = 'appreciated' | 'viewed'

/** `followed`: the signed-in user's interests, for the "For you" feed (WP-2.1). */
export const feedKey = (category: string, followed: string[] = [], filters: FeedFilters = {}) =>
  ['public-feed', category, followed.join(','), filters] as const

export async function getFeed(
  category: string,
  cursor: string | null,
  {
    followed = [],
    perPage = 24,
    excludeSupplier,
    filters = {},
    curated,
  }: { followed?: string[]; perPage?: number; excludeSupplier?: string; filters?: FeedFilters; curated?: boolean } = {},
): Promise<FeedPage> {
  try {
    const params = {
      category: category || undefined,
      categories: !category && followed.length ? followed.join(',') : undefined,
      exclude_supplier: excludeSupplier,
      // The API rejects a search shorter than 2 characters.
      q: (filters.q ?? '').trim().length >= 2 ? filters.q?.trim() : undefined,
      exact: (filters.q && filters.exact) || undefined,
      packages: filters.packages || undefined,
      location: filters.location || undefined,
      event: filters.event || undefined,
      date: filters.date || undefined, availability: (filters.date && filters.availability) || undefined,
      min_price: filters.min_price || undefined,
      max_price: filters.max_price || undefined,
      verified: filters.verified || undefined,
      // Category details (WP-2.12): the API accepts `attr` only with one category.
      guests: filters.guests || undefined,
      attr: category ? filters.attr || undefined : undefined,
      sort: filters.sort,
      // "Best of foreventsPh" admin picks, newest pick first (WP-2.4).
      curated: curated ? 1 : undefined,
      cursor: cursor ?? undefined,
      per_page: perPage,
    }
    return feedPageSchema.parse((await api.get('/portfolio', { params })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

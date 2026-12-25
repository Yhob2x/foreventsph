import { z } from 'zod'
import { api, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'

const variantSchema = z.object({
  disk: z.string(), path: z.string(), url: z.string(), width: z.number(), height: z.number(), mime_type: z.string(),
})
const videoSchema = z.object({ provider: z.enum(['youtube', 'vimeo', 'facebook']), url: z.string().url(), embed_url: z.string().url() })
const itemSchema = z.object({
  id: z.string().length(26), caption: z.string().nullable(), alt_text: z.string().nullable(),
  // Photos and video links (WP-2.10); a video has no processing status or image variants.
  type: z.enum(['image', 'video_link']).default('image'), video: videoSchema.nullable().default(null),
  album: z.string().length(26).nullable().default(null),
  visibility: z.enum(['visible', 'hidden', 'hidden_by_plan']), moderation_status: z.string(),
  sort_order: z.number().int(), processing_status: z.enum(['pending', 'processing', 'ready', 'failed']).nullable(),
  size_bytes: z.number().int(), image: z.object({ thumb: variantSchema.optional(), card: variantSchema.optional(), large: variantSchema.optional() }),
  created_at: z.string().nullable(),
})
export type PortfolioItem = z.infer<typeof itemSchema>
/** Shown to everyone once the business is published, so it can be shared. */
export const isPublicPhoto = (item: PortfolioItem) =>
  item.type === 'image' && item.visibility === 'visible' && item.moderation_status === 'approved' && item.processing_status === 'ready'
/** The name shown and read for one work: its caption or description, else its place in the list. */
export const itemName = (item: PortfolioItem, index: number) => item.caption || item.alt_text || `${item.type === 'video_link' ? 'Video' : 'Photo'} ${index + 1}`
/** `refetchInterval` while uploaded photos are still being processed. */
export const pollWhileProcessing = (items: PortfolioItem[] | undefined) =>
  items?.some((item) => item.processing_status === 'pending' || item.processing_status === 'processing') ? 2500 : false
export type PortfolioItemChanges = Partial<{ caption: string | null; alt_text: string | null; visibility: 'visible' | 'hidden'; album: string | null }>

const albumSchema = z.object({
  id: z.string().length(26), title: z.string(), description: z.string().nullable(), event_type: z.string().nullable(),
  location: z.string().nullable(), event_month: z.string().nullable(), category: z.string().nullable(), service: z.string().nullable(),
  cover: z.string().nullable(), layout: z.enum(['gallery', 'pairs']), visibility: z.enum(['visible', 'hidden']),
  // Album tags (WP-2.13) as `attribute-key:option-key`.
  tags: z.array(z.string()).default([]),
  sort_order: z.number().int(), items_count: z.number().int(),
})
export type PortfolioAlbum = z.infer<typeof albumSchema>
export type AlbumInput = {
  title: string; description: string | null; event_type: string | null; location: string | null; event_month: string | null
  category: string | null; service: string | null; visibility: 'visible' | 'hidden'; cover?: string | null
  layout: 'gallery' | 'pairs'; tags: string[]
}

const base = (id: string) => `/supplier/businesses/${encodeURIComponent(id)}/portfolio`
const albums = (id: string) => `/supplier/businesses/${encodeURIComponent(id)}/albums`
async function call<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try { return z.object({ data: schema }).parse((await run()).data).data }
  catch (error) { throw toApiError(error) }
}
export const portfolioKey = (id: string) => ['supplier', 'business', id, 'portfolio'] as const
export const getPortfolio = (id: string) => call(() => api.get(base(id)), z.array(itemSchema))
export async function uploadPortfolioImage(id: string, file: File, caption: string, altText: string, rightsAttested: boolean, onProgress?: (percent: number) => void) {
  const body = new FormData()
  body.append('image', file)
  body.append('caption', caption)
  body.append('alt_text', altText)
  body.append('rights_attested', rightsAttested ? '1' : '0')
  return call(() => api.post(base(id), body, {
    timeout: UPLOAD_TIMEOUT, onUploadProgress: ({ progress }) => { if (progress !== undefined) onProgress?.(Math.round(progress * 100)) },
  }), itemSchema)
}
export const updatePortfolioItem = (id: string, itemId: string, input: PortfolioItemChanges) =>
  call(() => api.patch(`${base(id)}/${encodeURIComponent(itemId)}`, input), itemSchema)
export async function deletePortfolioItem(id: string, itemId: string) {
  try { await api.delete(`${base(id)}/${encodeURIComponent(itemId)}`) } catch (error) { throw toApiError(error) }
}
export async function reorderPortfolio(id: string, ids: string[]) {
  try { await api.patch(`${base(id)}/reorder`, { items: ids }) } catch (error) { throw toApiError(error) }
}
export const addVideoLink = (id: string, url: string, caption: string, rightsAttested: boolean) =>
  call(() => api.post(`${base(id)}/videos`, { url, caption: caption || null, rights_attested: rightsAttested }), itemSchema)

export const albumsKey = (id: string) => ['supplier', 'business', id, 'albums'] as const
export const getAlbums = (id: string) => call(() => api.get(albums(id)), z.array(albumSchema))
export const createAlbum = (id: string, input: AlbumInput) => call(() => api.post(albums(id), input), albumSchema)
export const updateAlbum = (id: string, albumId: string, input: Partial<AlbumInput>) =>
  call(() => api.patch(`${albums(id)}/${encodeURIComponent(albumId)}`, input), albumSchema)
export async function deleteAlbum(id: string, albumId: string) {
  try { await api.delete(`${albums(id)}/${encodeURIComponent(albumId)}`) } catch (error) { throw toApiError(error) }
}
export async function reorderAlbums(id: string, ids: string[]) {
  try { await api.patch(`${albums(id)}/reorder`, { albums: ids }) } catch (error) { throw toApiError(error) }
}

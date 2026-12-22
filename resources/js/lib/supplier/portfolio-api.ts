import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const variantSchema = z.object({
  disk: z.string(), path: z.string(), url: z.string(), width: z.number(), height: z.number(), mime_type: z.string(),
})
const itemSchema = z.object({
  id: z.string().length(26), caption: z.string().nullable(), alt_text: z.string().nullable(),
  visibility: z.enum(['visible', 'hidden', 'hidden_by_plan']), moderation_status: z.string(),
  sort_order: z.number().int(), processing_status: z.enum(['pending', 'processing', 'ready', 'failed']),
  size_bytes: z.number().int(), image: z.object({ thumb: variantSchema.optional(), card: variantSchema.optional(), large: variantSchema.optional() }),
  created_at: z.string().nullable(),
})
export type PortfolioItem = z.infer<typeof itemSchema>
export type PortfolioItemChanges = Partial<{ caption: string | null; alt_text: string | null; visibility: 'visible' | 'hidden' }>

const base = (id: string) => `/supplier/businesses/${encodeURIComponent(id)}/portfolio`
async function call<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try { return z.object({ data: schema }).parse((await run()).data).data }
  catch (error) { throw toApiError(error) }
}
export const portfolioKey = (id: string) => ['supplier', 'business', id, 'portfolio'] as const
export const getPortfolio = (id: string) => call(() => api.get(base(id)), z.array(itemSchema))
export async function uploadPortfolioImage(id: string, file: File, caption: string, altText: string, rightsAttested: boolean) {
  const body = new FormData()
  body.append('image', file)
  body.append('caption', caption)
  body.append('alt_text', altText)
  body.append('rights_attested', rightsAttested ? '1' : '0')
  return call(() => api.post(base(id), body, { timeout: 60_000 }), itemSchema)
}
export const updatePortfolioItem = (id: string, itemId: string, input: PortfolioItemChanges) =>
  call(() => api.patch(`${base(id)}/${encodeURIComponent(itemId)}`, input), itemSchema)
export async function deletePortfolioItem(id: string, itemId: string) {
  try { await api.delete(`${base(id)}/${encodeURIComponent(itemId)}`) } catch (error) { throw toApiError(error) }
}
export async function reorderPortfolio(id: string, ids: string[]) {
  try { await api.patch(`${base(id)}/reorder`, { items: ids }) } catch (error) { throw toApiError(error) }
}

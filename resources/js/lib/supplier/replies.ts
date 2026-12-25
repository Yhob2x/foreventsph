import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const replySchema = z.object({ id: z.string(), title: z.string(), body: z.string() })
const listSchema = z.object({ data: z.array(replySchema), meta: z.object({ can_use: z.boolean(), max: z.number() }) })

export type SavedReply = z.infer<typeof replySchema>
export type SavedReplyInput = Omit<SavedReply, 'id'>

export const REPLY_TITLE_MAX = 80
export const REPLY_BODY_MAX = 1000

export const repliesKey = (business: string) => ['supplier', 'businesses', business, 'replies'] as const
const base = (business: string) => `/supplier/businesses/${encodeURIComponent(business)}/replies`

async function call<T>(run: () => Promise<T>): Promise<T> {
  try { return await run() } catch (error) { throw toApiError(error) }
}

export const getReplies = (business: string) => call(async () => listSchema.parse((await api.get(base(business))).data))
export const createReply = (business: string, input: SavedReplyInput) => call(async () => { await api.post(base(business), input) })
export const updateReply = (business: string, id: string, input: SavedReplyInput) => call(async () => { await api.patch(`${base(business)}/${encodeURIComponent(id)}`, input) })
export const deleteReply = (business: string, id: string) => call(async () => { await api.delete(`${base(business)}/${encodeURIComponent(id)}`) })

/** "{name}" becomes the customer's name, or "there" where this business may not see it. */
export const fillName = (body: string, name: string | null) => body.replaceAll('{name}', () => name?.trim() || 'there')

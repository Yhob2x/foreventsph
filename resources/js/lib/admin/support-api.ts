import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { supportMessageSchema, type SupportMessage } from '@/lib/help'

/** Mirrors App\Http\Controllers\Api\Admin\SupportController (WP-9.15). `name` is null for a visitor without an account. */
const threadSchema = z.object({
  id: z.string(),
  status: z.enum(['waiting', 'answered', 'closed']),
  name: z.string().nullable(),
  email: z.string().nullable(),
  businesses: z.array(z.object({ id: z.string(), name: z.string() })),
  last_message: supportMessageSchema,
})
const pageSchema = z.object({
  data: z.array(threadSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type SupportThread = z.infer<typeof threadSchema>
export type SupportStatus = SupportThread['status']
export const adminSupportKey = ['admin', 'support'] as const

const path = (id: string) => `/admin/support/${encodeURIComponent(id)}`

export async function listSupport(status: SupportStatus, page = 1, q?: string) {
  try {
    return pageSchema.parse((await api.get('/admin/support', { params: { status, page, q } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function listSupportMessages(id: string): Promise<SupportMessage[]> {
  try {
    return z.object({ data: z.array(supportMessageSchema) }).parse((await api.get(`${path(id)}/messages`)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function replySupport(id: string, body: string): Promise<void> {
  try {
    await api.post(`${path(id)}/messages`, { body })
  } catch (error) {
    throw toApiError(error)
  }
}

/** `seen`: the newest message on screen. The server refuses when a newer one came in. */
export async function closeSupport(id: string, seen: string): Promise<void> {
  try {
    await api.post(`${path(id)}/close`, { seen })
  } catch (error) {
    throw toApiError(error)
  }
}

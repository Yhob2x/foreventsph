import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Resources\SupportMessageResource (WP-9.15). */
export const supportMessageSchema = z.object({
  id: z.string(),
  from: z.enum(['person', 'admin']),
  body: z.string(),
  created_at: z.string().nullable(),
  attachments: z.array(z.object({ id: z.string(), file_name: z.string(), size_bytes: z.number() })),
})
const chatSchema = z.object({ data: z.object({ started: z.boolean(), messages: z.array(supportMessageSchema) }) })

export type SupportMessage = z.infer<typeof supportMessageSchema>

export const helpKey = ['help'] as const

/** A visitor's own help chat (signed-in people have tickets: lib/support). Reading marks the answers read. */
export async function getHelpChat() {
  try {
    return chatSchema.parse((await api.get('/help')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function sendHelpMessage(body: string, email?: string): Promise<SupportMessage> {
  try {
    return z.object({ data: supportMessageSchema }).parse((await api.post('/help/messages', { body, email })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

const listeners = new Set<() => void>()
/** Opens the help chat over the page. The layouts hold it (HelpDialog), so a menu that closes does not take it along. */
export const openHelp = () => listeners.forEach((listener) => listener())
export function onOpenHelp(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

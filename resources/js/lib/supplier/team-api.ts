import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const invitePreviewSchema = z.object({
  business: z.string(),
  role: z.string(),
  email_hint: z.string(),
  usable: z.boolean(),
  expires_at: z.string(),
})

export type InvitePreview = z.infer<typeof invitePreviewSchema>

async function call<T>(request: Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return z.object({ data: schema }).parse((await request).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const fetchInvite = (token: string) => call(api.get(`/supplier-invites/${encodeURIComponent(token)}`), invitePreviewSchema)
export const acceptInvite = (token: string) =>
  call(api.post(`/supplier-invites/${encodeURIComponent(token)}/accept`), z.object({ business: z.object({ id: z.string(), slug: z.string(), name: z.string() }) }))

import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Admin email to suppliers (WP-2.7a). */
export type MessageAudience = 'all' | 'verification_pending' | 'verified' | 'draft' | 'supplier'

const recipientsSchema = z.object({ data: z.object({ recipients: z.number() }) })

async function parse<T>(promise: Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try { return schema.parse((await promise).data) } catch (error) { throw toApiError(error) }
}

export async function searchSuppliers(q: string) {
  return (await parse(api.get('/admin/supplier-messages/suppliers', { params: { q } }),
    z.object({ data: z.array(z.object({ id: z.string(), name: z.string() })) }))).data
}

export async function countRecipients(audience: MessageAudience, supplier?: string) {
  return (await parse(api.get('/admin/supplier-messages/count', { params: { audience, supplier } }), recipientsSchema)).data.recipients
}

export async function sendSupplierMessage(input: { audience: MessageAudience; supplier?: string; subject: string; body: string }) {
  return (await parse(api.post('/admin/supplier-messages', input), recipientsSchema)).data.recipients
}

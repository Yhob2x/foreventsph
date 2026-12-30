import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\InquiryController (WP-9.33): no people and no messages. */
const inquirySchema = z.object({
  id: z.string(),
  sent_at: z.string().nullable(),
  supplier: z.object({ id: z.string(), name: z.string(), deleted: z.boolean() }).nullable(),
  customer_id: z.string().nullable(),
  status: z.string(),
  outcome: z.string().nullable(),
  spam_score: z.number(),
  spam: z.boolean(),
})
const pageSchema = z.object({
  data: z.array(inquirySchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})
export const adminInquiriesKey = ['admin', 'inquiries'] as const

export async function listAdminInquiries(show: 'all' | 'spam', q = '', page = 1) {
  try {
    return pageSchema.parse((await api.get('/admin/inquiries', { params: { show, q: q || undefined, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

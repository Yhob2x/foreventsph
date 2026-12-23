import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { threadSummarySchema } from '@/lib/inquiry-thread-summary'

/** Mirrors App\Http\Controllers\Api\MyInquiryController (WP-2.6). */
const myInquirySchema = z.object({
  id: z.string(),
  // slug and logo_url are null when the supplier is no longer listed.
  supplier: z.object({ name: z.string().nullable(), slug: z.string().nullable(), logo_url: z.string().nullable() }),
  event_type: z.string().nullable(),
  event_date: z.string().nullable(),
  created_at: z.string().nullable(),
  status: z.enum(['sent', 'seen', 'replied', 'closed']),
  thread: threadSummarySchema,
})

const pageSchema = z.object({
  data: z.array(myInquirySchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type MyInquiry = z.infer<typeof myInquirySchema>
export type MyInquiryPage = z.infer<typeof pageSchema>

export const myInquiriesKey = ['me', 'inquiries'] as const

/** `inquiry` narrows the list to the one a notification links to. */
export async function listMyInquiries(page: number, inquiry?: string): Promise<MyInquiryPage> {
  try {
    return pageSchema.parse((await api.get('/me/inquiries', { params: { page, inquiry } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

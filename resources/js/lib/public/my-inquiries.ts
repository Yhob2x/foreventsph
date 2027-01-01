import { z } from 'zod'
import { api, ensureCsrfCookie, toApiError } from '@/lib/api'
import { threadSummarySchema } from '@/lib/inquiry-thread-summary'

/** Mirrors App\Http\Controllers\Api\MyInquiryController (WP-2.6). */
const myInquirySchema = z.object({
  id: z.string(),
  // slug and logo_url are null when the supplier is no longer listed.
  supplier: z.object({ name: z.string().nullable(), slug: z.string().nullable(), logo_url: z.string().nullable() }),
  event_type: z.string().nullable(),
  event_date: z.string().nullable(),
  event_time: z.string().nullish(),
  created_at: z.string().nullable(),
  /** What the customer wrote in the inquiry itself. */
  message: z.string().nullish(),
  status: z.enum(['sent', 'seen', 'replied', 'closed']),
  thread: threadSummarySchema,
  /** About a full event package (WP-8.2): the plan started from it, or whether one can be started. */
  full_package: z.object({ name: z.string(), plan: z.string().nullable(), can_start: z.boolean() }).nullable(),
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

/** Lets the organizer manage a plan of the customer. Doing it again gives the same plan. */
export async function startOrganizerPlan(inquiry: string): Promise<string> {
  try {
    await ensureCsrfCookie()
    return z.object({ data: z.object({ plan: z.string() }) }).parse((await api.post(`/me/inquiries/${encodeURIComponent(inquiry)}/plan`)).data).data.plan
  } catch (error) {
    throw toApiError(error)
  }
}

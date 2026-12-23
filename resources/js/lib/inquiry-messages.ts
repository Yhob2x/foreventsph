import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { myInquiriesKey } from '@/lib/public/my-inquiries'
import { inquiriesKey } from '@/lib/supplier/api'

/** Mirrors App\Http\Requests\StoreInquiryMessageRequest::MAX_LENGTH. */
export const MESSAGE_MAX_LENGTH = 2000

/** Mirrors App\Http\Resources\InquiryMessageResource (WP-2.6). `body` is null once an admin removed the message. */
const messageSchema = z.object({
  id: z.string(),
  from: z.enum(['customer', 'supplier']),
  body: z.string().nullable(),
  removed: z.boolean(),
  created_at: z.string().nullable(),
})
const pageSchema = z.object({
  data: z.array(messageSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number(), can_send: z.boolean() }),
})

export type InquiryMessage = z.infer<typeof messageSchema>
export type InquiryMessagePage = z.infer<typeof pageSchema>
/** One thread, seen from the customer's or the supplier's side. */
export type ThreadRef = { side: 'customer'; inquiry: string } | { side: 'supplier'; business: string; inquiry: string }

const path = (thread: ThreadRef) => thread.side === 'customer'
  ? `/me/inquiries/${encodeURIComponent(thread.inquiry)}/messages`
  : `/supplier/businesses/${encodeURIComponent(thread.business)}/inquiries/${encodeURIComponent(thread.inquiry)}/messages`

export const threadKey = (thread: ThreadRef) => ['inquiry-messages', thread.side, thread.inquiry] as const
/** The inquiry list that shows this thread's counts. */
export const threadListKey = (thread: ThreadRef) => (thread.side === 'customer' ? myInquiriesKey : inquiriesKey(thread.business))

/** Newest first. Reading marks the other side's messages read. */
export async function listInquiryMessages(thread: ThreadRef, page: number): Promise<InquiryMessagePage> {
  try {
    return pageSchema.parse((await api.get(path(thread), { params: { page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function sendInquiryMessage(thread: ThreadRef, body: string): Promise<InquiryMessage> {
  try {
    return z.object({ data: messageSchema }).parse((await api.post(path(thread), { body })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

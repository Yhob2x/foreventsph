import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { myInquiriesKey } from '@/lib/public/my-inquiries'
import { myProposalKey } from '@/lib/public/proposals'
import { inquiriesKey, leadsKey } from '@/lib/supplier/api'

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
/** One thread, seen from the customer's or the supplier's side: on an inquiry, or on an offer (WP-8.3). */
export type ThreadRef =
  | { side: 'customer'; inquiry: string } | { side: 'supplier'; business: string; inquiry: string }
  | { side: 'customer'; proposal: string } | { side: 'supplier'; business: string; lead: string }

const path = (thread: ThreadRef) => {
  const base = thread.side === 'customer' ? '/me' : `/supplier/businesses/${encodeURIComponent(thread.business)}`
  const on = 'inquiry' in thread ? `inquiries/${encodeURIComponent(thread.inquiry)}`
    : thread.side === 'customer' ? `proposals/${encodeURIComponent(thread.proposal)}` : `leads/${encodeURIComponent(thread.lead)}`
  return `${base}/${on}/messages`
}

export const threadKey = (thread: ThreadRef) => ['inquiry-messages', path(thread)] as const
/** The lists and pages that show this thread's counts. The offers of a request are compared in one of them. */
export const threadListKeys = (thread: ThreadRef): (readonly unknown[])[] => 'inquiry' in thread
  ? [thread.side === 'customer' ? myInquiriesKey : inquiriesKey(thread.business)]
  : thread.side === 'customer' ? [myProposalKey(thread.proposal), ['me', 'event-requests']] : [leadsKey(thread.business)]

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

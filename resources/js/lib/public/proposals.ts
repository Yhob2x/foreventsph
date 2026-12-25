import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { threadSummarySchema } from '@/lib/inquiry-thread-summary'

/** Mirrors App\Http\Resources\MyProposalResource (WP-3.3, WP-3.4): the supplier as a public card only. */
const proposalSchema = z.object({
  id: z.string(),
  event_request_id: z.string(),
  status: z.enum(['sent', 'viewed', 'accepted', 'declined', 'expired', 'withdrawn']),
  can_decline: z.boolean(),
  can_accept: z.boolean(),
  /** When this supplier was allowed to see the customer's contact; never the contact itself. */
  contact_shared_at: z.string().nullable(),
  can_share_contact: z.boolean(),
  category: z.object({ slug: z.string(), name: z.string() }).nullable(),
  supplier: z.object({ name: z.string(), slug: z.string(), listed: z.boolean().default(true), logo_url: z.string().nullable(), verified: z.boolean() }),
  /** From a supplier who applied, not one that was matched (WP-8.1). */
  applied: z.boolean().default(false),
  /** Messages with this supplier about the request (WP-8.3). */
  thread: threadSummarySchema.optional(),
  title: z.string(),
  summary: z.string().nullable(),
  exclusions: z.string().nullable(),
  /** Null: the supplier did not say. Never a reservation. */
  availability: z.enum(['available', 'needs_confirmation']).nullable(),
  photos: z.array(z.object({ id: z.string(), url: z.string().nullable(), srcset: z.string().nullable(), alt_text: z.string().nullable(), caption: z.string().nullable() })),
  items: z.array(z.object({ description: z.string(), quantity: z.string(), unit_price: z.string(), line_total: z.string() })),
  total_amount: z.string(),
  currency: z.literal('PHP'),
  valid_until: z.string(),
  terms_note: z.string().nullable(),
  sent_at: z.string().nullable(),
  viewed_at: z.string().nullable(),
  accepted_at: z.string().nullable(),
  declined_at: z.string().nullable(),
  decline_reason: z.string().nullable(),
})

export type MyProposal = z.infer<typeof proposalSchema>

export const myProposalsKey = (requestId: string) => ['me', 'event-requests', requestId, 'proposals'] as const
export const myProposalKey = (id: string) => ['me', 'proposals', id] as const

async function call<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return z.object({ data: schema }).parse((await run()).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const listMyProposals = (requestId: string) => call(() => api.get(`/me/event-requests/${encodeURIComponent(requestId)}/proposals`), z.array(proposalSchema))
/** Opening a sent proposal marks it viewed on the server. */
export const getMyProposal = (id: string) => call(() => api.get(`/me/proposals/${encodeURIComponent(id)}`), proposalSchema)
/** Not a booking or payment (BR-185): shares the customer's contact with that supplier only (consent required). */
export const acceptMyProposal = (id: string) => call(() => api.post(`/me/proposals/${encodeURIComponent(id)}/accept`, { consent: true }), proposalSchema)
/** "Share my contact" with one supplier on the request without accepting (REQ-M24-03). */
export const shareMyContact = (requestId: string, supplierSlug: string) =>
  call(() => api.post(`/me/event-requests/${encodeURIComponent(requestId)}/share-contact`, { consent: true, supplier: supplierSlug }),
    z.object({ supplier: z.string(), contact_shared_at: z.string() }))
export const declineMyProposal = (id: string, reason: string | null) =>
  call(() => api.post(`/me/proposals/${encodeURIComponent(id)}/decline`, reason ? { reason } : {}), proposalSchema)

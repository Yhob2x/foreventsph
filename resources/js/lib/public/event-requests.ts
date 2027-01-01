import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Resources\MyEventRequestResource (WP-2.5, WP-3.1 matching fields). */
const named = z.object({ slug: z.string(), name: z.string() })
const eventRequestSchema = z.object({
  id: z.string(),
  // A spam rejection reads as closed; open = shared with matched suppliers (WP-3.1).
  status: z.enum(['draft', 'submitted', 'matching', 'open', 'closed', 'expired', 'cancelled']),
  can_cancel: z.boolean(),
  event_type: named.nullable(),
  event_date: z.string().nullable(),
  event_time: z.string().nullish(),
  location: named.nullable(),
  guest_count: z.number(),
  budget_total: z.string().nullable(),
  categories: z.array(named),
  notes: z.string().nullable(),
  // Real lead count only; never which suppliers.
  suppliers_found: z.number(),
  suppliers_declined: z.number(),
  // Suppliers who applied and sent an offer (WP-8.1), and whether more can.
  applications: z.number().default(0),
  open_to_applications: z.boolean().default(false),
  // Requested services nobody matched, once matching ran (BR-158).
  unmatched_categories: z.array(z.string()),
  declined_categories: z.array(z.string()).default([]),
  created_at: z.string().nullable(),
})
const pageSchema = z.object({
  data: z.array(eventRequestSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type MyEventRequest = z.infer<typeof eventRequestSchema>
export type MyEventRequestPage = z.infer<typeof pageSchema>
export type NewEventRequest = {
  categories: string[]
  event_type: string
  event_date: string
  event_time?: string
  location: string
  guest_count: number
  budget_total?: number
  notes?: string
  consent: true
  /** Other verified suppliers may apply (WP-8.1). */
  open_to_applications?: true
  /** The event plan it is sent from. */
  plan?: string
}

export const myEventRequestsKey = ['me', 'event-requests'] as const

export async function listMyEventRequests(page: number, plan?: string): Promise<MyEventRequestPage> {
  try {
    return pageSchema.parse((await api.get('/me/event-requests', { params: { page, plan } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function createEventRequest(input: NewEventRequest): Promise<MyEventRequest> {
  try {
    return z.object({ data: eventRequestSchema }).parse((await api.post('/me/event-requests', input)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function cancelEventRequest(id: string): Promise<MyEventRequest> {
  try {
    return z.object({ data: eventRequestSchema }).parse((await api.post(`/me/event-requests/${encodeURIComponent(id)}/cancel`)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

/** No new applications; offers already sent stay. */
export async function closeApplications(id: string): Promise<MyEventRequest> {
  try {
    return z.object({ data: eventRequestSchema }).parse((await api.post(`/me/event-requests/${encodeURIComponent(id)}/close-applications`)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

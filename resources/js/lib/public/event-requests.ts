import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Resources\MyEventRequestResource (WP-2.5). */
const named = z.object({ slug: z.string(), name: z.string() })
const eventRequestSchema = z.object({
  id: z.string(),
  // A spam rejection reads as closed; draft, matching and open arrive with Phase 3 matching.
  status: z.enum(['draft', 'submitted', 'matching', 'open', 'closed', 'expired', 'cancelled']),
  can_cancel: z.boolean(),
  event_type: named.nullable(),
  event_date: z.string().nullable(),
  location: named.nullable(),
  guest_count: z.number(),
  budget_total: z.string().nullable(),
  categories: z.array(named),
  notes: z.string().nullable(),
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
  location: string
  guest_count: number
  budget_total?: number
  notes?: string
  consent: true
}

export const myEventRequestsKey = ['me', 'event-requests'] as const

export async function listMyEventRequests(page: number): Promise<MyEventRequestPage> {
  try {
    return pageSchema.parse((await api.get('/me/event-requests', { params: { page } })).data)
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

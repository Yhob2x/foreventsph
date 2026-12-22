import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\EventRequestController (WP-2.5). */
const STATUSES = ['draft', 'submitted', 'matching', 'open', 'closed', 'expired', 'cancelled', 'rejected_spam'] as const
const summarySchema = z.object({
  id: z.string(),
  status: z.enum(STATUSES),
  event_type: z.string().nullable(),
  event_date: z.string().nullable(),
  location: z.string().nullable(),
  guest_count: z.number(),
  budget_total: z.string().nullable(),
  categories: z.array(z.string()),
  notes: z.string().nullable(),
  created_at: z.string().nullable(),
})
const detailSchema = summarySchema.extend({
  admin_note: z.string().nullable(),
  consent_given_at: z.string().nullable(),
  customer: z.object({ name: z.string(), email: z.string(), mobile_number: z.string().nullable() }).nullable(),
})
const pageSchema = z.object({
  data: z.array(summarySchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type AdminEventRequest = z.infer<typeof summarySchema>
export type AdminEventRequestDetail = z.infer<typeof detailSchema>
export type AdminEventRequestStatus = AdminEventRequest['status']
export type EventRequestFilters = { status?: string; category?: string; location?: string; date_from?: string; date_to?: string }
export type EventRequestDecision = 'close' | 'reject-spam'
export const adminEventRequestsKey = ['admin', 'event-requests'] as const

export async function listAdminEventRequests(filters: EventRequestFilters, page = 1) {
  const params = Object.fromEntries(Object.entries({ ...filters, page }).filter(([, value]) => value !== '' && value !== undefined))
  try {
    return pageSchema.parse((await api.get('/admin/event-requests', { params })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Includes the customer's contact for manual follow-up; the server audits each view. */
export async function getAdminEventRequest(id: string): Promise<AdminEventRequestDetail> {
  try {
    return z.object({ data: detailSchema }).parse((await api.get(`/admin/event-requests/${encodeURIComponent(id)}`)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function decideEventRequest(id: string, decision: EventRequestDecision, note: string): Promise<AdminEventRequest> {
  try {
    return z.object({ data: summarySchema }).parse((await api.post(`/admin/event-requests/${encodeURIComponent(id)}/${decision}`, { note })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

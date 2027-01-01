import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\EventRequestController (WP-2.5) and MatchingSettingsController (WP-3.1). */
const STATUSES = ['draft', 'submitted', 'matching', 'open', 'closed', 'expired', 'cancelled', 'rejected_spam'] as const
const summarySchema = z.object({
  id: z.string(),
  status: z.enum(STATUSES),
  event_type: z.string().nullable(),
  event_date: z.string().nullable(),
  event_time: z.string().nullish(),
  location: z.string().nullable(),
  guest_count: z.number(),
  budget_total: z.string().nullable(),
  categories: z.array(z.string()),
  // Requested services without a matched supplier, once matching has run.
  unmatched_categories: z.array(z.string()).default([]),
  declined_categories: z.array(z.string()).default([]),
  notes: z.string().nullable(),
  created_at: z.string().nullable(),
})
const leadsSchema = {
  matched_at: z.string().nullable(),
  leads: z.array(z.object({
    supplier: z.object({ name: z.string().nullable(), slug: z.string().nullable() }),
    category: z.string().nullable(),
    status: z.string(),
    /** `applied`: the supplier applied to an open job (WP-8.1). */
    source: z.string().optional(),
    distributed_at: z.string(),
  })),
  matches: z.array(z.object({
    supplier: z.object({ name: z.string().nullable(), slug: z.string().nullable() }),
    category: z.string().nullable(),
    is_selected: z.boolean(),
    rank_position: z.number().nullable(),
    reason: z.string().nullable(),
  })),
}
const detailSchema = summarySchema.extend({
  ...leadsSchema,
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

/** "Run matching again": idempotent; returns the request with its leads and how many were new. */
export async function rematchEventRequest(id: string) {
  try {
    return z.object({ data: summarySchema.extend(leadsSchema), meta: z.object({ new_leads: z.number() }) })
      .parse((await api.post(`/admin/event-requests/${encodeURIComponent(id)}/match`)).data)
  } catch (error) {
    throw toApiError(error)
  }
}

const matchingSettingsSchema = z.object({ suppliers_per_category: z.number(), monthly_lead_cap: z.number() })
export type MatchingSettings = z.infer<typeof matchingSettingsSchema>
export const matchingSettingsKey = ['admin', 'matching-settings'] as const

/** OD-15 limits; super admins only (`settings.manage`), others get 403. */
export async function getMatchingSettings(): Promise<MatchingSettings> {
  try {
    return z.object({ data: matchingSettingsSchema }).parse((await api.get('/admin/matching-settings')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function updateMatchingSettings(input: MatchingSettings): Promise<MatchingSettings> {
  try {
    return z.object({ data: matchingSettingsSchema }).parse((await api.put('/admin/matching-settings', input)).data).data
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

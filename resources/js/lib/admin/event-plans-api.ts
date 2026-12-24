import { z } from 'zod'
import { API_BASE, api, toApiError } from '@/lib/api'
import { planContentSchema, publishedPlanCardSchema } from '@/lib/event-plans'

/** Mirrors App\Http\Controllers\Api\Admin\EventPlanTemplateController and EventPlanAnalyticsController (WP-6.1). */
export const eventPlanStatuses = ['pending', 'published', 'unlisted', 'hidden', 'reported', 'rejected'] as const
export type EventPlanStatus = (typeof eventPlanStatuses)[number]

const summarySchema = z.object({
  id: z.string(),
  state: z.enum(['hidden', 'private', 'unlisted', 'public']),
  has_live_version: z.boolean(),
  open_reports: z.number(),
  views: z.number(),
  copies: z.number(),
  /** null while the plan has no public page. */
  slug: z.string().nullable(),
  creator: z.object({ id: z.string(), account_name: z.string(), publishing_suspended: z.boolean() }),
})
const rowSchema = publishedPlanCardSchema.extend(summarySchema.shape)
const pageSchema = z.object({
  data: z.array(rowSchema),
  counts: z.object({ pending: z.number(), reported: z.number() }),
  meta: z.object({ current_page: z.number(), last_page: z.number(), total: z.number() }).transform((meta) => ({ ...meta, per_page: 20 })),
})
const versionStatus = z.enum(['unreviewed', 'pending', 'approved', 'rejected', 'withdrawn'])
const detailSchema = summarySchema.extend({
  /** The version in `content`: the one waiting for a decision, else the live one, else the newest. */
  version: z.object({ number: z.number(), status: versionStatus, is_live: z.boolean() }),
  content: planContentSchema,
  versions: z.array(z.object({
    number: z.number(), visibility: z.enum(['private', 'unlisted', 'public']), status: versionStatus, is_live: z.boolean(),
    submitted_at: z.string(), reviewed_at: z.string().nullable(), reviewed_by: z.string().nullable(), reason: z.string().nullable(),
  })),
  history: z.array(z.object({
    action: z.string(), by: z.string().nullable(), reason: z.string().nullable(), at: z.string(),
    // Free-form per action; only the status change is shown.
    changes: z.object({ status: z.object({ before: z.string(), after: z.string() }).optional().catch(undefined) }).nullable().catch(null),
  })),
})
const reportSchema = z.object({
  from: z.string(),
  to: z.string(),
  plans_created: z.number(),
  plans_copied: z.number(),
  plans_published: z.number(),
  waiting_for_review: z.number(),
  plan_views: z.number(),
  copies_of_published: z.number(),
  active_planners: z.number(),
  tasks_completed: z.number(),
  suppliers_added: z.number(),
  inquiries: z.number(),
  // null while there is nothing to divide by.
  copy_rate: z.number().nullable(),
  activation_rate: z.number().nullable(),
  inquiry_rate: z.number().nullable(),
})
const weightsSchema = z.object({ category: z.number(), location: z.number(), quality: z.number(), portfolio: z.number(), response: z.number(), preferences: z.number() })

export type AdminEventPlan = z.infer<typeof rowSchema>
export type AdminEventPlanDetail = z.infer<typeof detailSchema>
export type EventPlanDecision = 'approve' | 'reject' | 'hide' | 'restore' | 'suspend-publishing' | 'allow-publishing'
export type EventPlanReport = z.infer<typeof reportSchema>
export type EventPlanReportFilters = { from?: string; to?: string; event_type?: string; location?: string; category?: string; publication?: string }
export type PlannerWeights = z.infer<typeof weightsSchema>

export const adminEventPlansKey = ['admin', 'event-plans'] as const
export const eventPlanReportKey = ['admin', 'event-plan-analytics'] as const
export const plannerWeightsKey = ['admin', 'event-plan-weights'] as const
export const adminEventPlanUrl = (id: string) => `/admin/event-plans?open=${encodeURIComponent(id)}`

export async function listAdminEventPlans(status: EventPlanStatus, page: number) {
  try {
    return pageSchema.parse((await api.get('/admin/event-plans', { params: { status, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function getAdminEventPlan(id: string): Promise<AdminEventPlanDetail> {
  try {
    return z.object({ data: detailSchema }).parse((await api.get(`/admin/event-plans/${encodeURIComponent(id)}`)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

/** `version`: the one the admin read, needed to approve or reject. */
export async function decideEventPlan(id: string, decision: EventPlanDecision, reason: string, version?: number): Promise<void> {
  try {
    await api.post(`/admin/event-plans/${encodeURIComponent(id)}/${decision}`, { reason, version })
  } catch (error) {
    throw toApiError(error)
  }
}

export async function getEventPlanReport(filters: EventPlanReportFilters): Promise<EventPlanReport> {
  try {
    return z.object({ data: reportSchema }).parse((await api.get('/admin/event-plan-analytics', { params: filters })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

/** A plain link: the browser downloads the file with the same session. */
export const eventPlanReportCsvUrl = (filters: EventPlanReportFilters) => `${API_BASE}/admin/event-plan-analytics.csv?${new URLSearchParams(filters)}`

export async function getPlannerWeights(): Promise<PlannerWeights> {
  try {
    return z.object({ data: weightsSchema }).parse((await api.get('/admin/event-plan-weights')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function savePlannerWeights(weights: PlannerWeights): Promise<PlannerWeights> {
  try {
    return z.object({ data: weightsSchema }).parse((await api.put('/admin/event-plan-weights', weights)).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

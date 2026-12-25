import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\ContentReportController (WP-2.11). */
const reportSchema = z.object({
  id: z.string(),
  status: z.enum(['open', 'in_review', 'actioned', 'dismissed']),
  reason: z.string(),
  details: z.string().nullable(),
  reporter_email: z.string().nullable(),
  created_at: z.string().nullable(),
  resolved_at: z.string().nullable(),
  resolution_note: z.string().nullable(),
  open_reports_on_target: z.number(),
  target: z.object({
    type: z.enum(['supplier', 'portfolio_item', 'inquiry_message', 'event_plan']),
    supplier: z.object({ id: z.string(), name: z.string(), slug: z.string(), status: z.string(), deleted: z.boolean().default(false) }).nullable(),
    item: z.object({ id: z.string(), type: z.string(), caption: z.string().nullable(), thumb_url: z.string().nullable(), moderation_status: z.string() }).nullable(),
    // Without the text: readReportedMessage loads it and the server records that it was read.
    message: z.object({ id: z.string(), from: z.enum(['customer', 'supplier']), sent_at: z.string().nullable(), removed: z.boolean() }).nullable(),
    // `id` opens it in Event plans (WP-6.1); `supplier` is null then.
    event_plan: z.object({ id: z.string(), title: z.string(), slug: z.string(), creator_name: z.string(), hidden: z.boolean() }).nullable().default(null),
  }),
})
const pageSchema = z.object({
  data: z.array(reportSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type AdminReport = z.infer<typeof reportSchema>
export type ReportStatus = AdminReport['status']
export type ReportDecision = 'dismiss' | 'remove_item' | 'remove_message' | 'hide_plan' | 'suspend_supplier'
export const adminReportsKey = ['admin', 'reports'] as const

export async function listReports(status: ReportStatus, page = 1, q?: string) {
  try {
    return pageSchema.parse((await api.get('/admin/reports', { params: { status, page, q } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** The text of a reported private message (WP-2.6). Every call is audited. */
export async function readReportedMessage(id: string): Promise<string> {
  try {
    const response = await api.get(`/admin/reports/${encodeURIComponent(id)}/message`)
    return z.object({ data: z.object({ body: z.string() }) }).parse(response.data).data.body
  } catch (error) {
    throw toApiError(error)
  }
}

/** Resolves the report and every other unresolved report on the same target; returns how many. */
export async function decideReport(id: string, decision: ReportDecision, note: string, shownReason: string): Promise<number> {
  const url = `/admin/reports/${encodeURIComponent(id)}/${decision === 'dismiss' ? 'dismiss' : 'action'}`
  try {
    const response = await api.post(url, decision === 'dismiss' ? { note } : { action: decision, note, shown_reason: shownReason })
    return z.object({ data: z.object({ resolved_count: z.number() }) }).parse(response.data).data.resolved_count
  } catch (error) {
    throw toApiError(error)
  }
}

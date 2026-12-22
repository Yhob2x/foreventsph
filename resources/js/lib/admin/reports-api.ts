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
    type: z.enum(['supplier', 'portfolio_item']),
    supplier: z.object({ id: z.string(), name: z.string(), slug: z.string(), status: z.string() }).nullable(),
    item: z.object({ id: z.string(), type: z.string(), caption: z.string().nullable(), thumb_url: z.string().nullable(), moderation_status: z.string() }).nullable(),
  }),
})
const pageSchema = z.object({
  data: z.array(reportSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type AdminReport = z.infer<typeof reportSchema>
export type ReportStatus = AdminReport['status']
export type ReportDecision = 'dismiss' | 'remove_item' | 'suspend_supplier'
export const adminReportsKey = ['admin', 'reports'] as const

export async function listReports(status: ReportStatus, page = 1) {
  try {
    return pageSchema.parse((await api.get('/admin/reports', { params: { status, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Resolves the report and every other unresolved report on the same target; returns how many. */
export async function decideReport(id: string, decision: ReportDecision, note: string): Promise<number> {
  const url = `/admin/reports/${encodeURIComponent(id)}/${decision === 'dismiss' ? 'dismiss' : 'action'}`
  try {
    const response = await api.post(url, decision === 'dismiss' ? { note } : { action: decision, note })
    return z.object({ data: z.object({ resolved_count: z.number() }) }).parse(response.data).data.resolved_count
  } catch (error) {
    throw toApiError(error)
  }
}

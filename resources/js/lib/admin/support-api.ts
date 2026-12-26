import { z } from 'zod'
import { api, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'
import { supportMessageSchema } from '@/lib/help'
import { supportBody, supportCategorySchema, supportStatusSchema, type SupportStatus } from '@/lib/support'

/** Mirrors App\Http\Controllers\Api\Admin\SupportController (WP-9.18). */
export const SUPPORT_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number]
export const STATUS_LABEL: Record<SupportStatus, string> = {
  new: 'New', open: 'Open', in_progress: 'In progress', waiting_for_customer: 'Waiting for customer', waiting_for_admin: 'Waiting for admin', resolved: 'Resolved', closed: 'Closed',
}
export const USER_TYPE_LABEL = { customer: 'Customer', supplier: 'Supplier', visitor: 'Visitor', admin: 'Admin' } as const

const summarySchema = z.object({
  id: z.string(),
  number: z.string(),
  name: z.string().nullable(),
  user_type: z.enum(['customer', 'supplier', 'visitor', 'admin']),
  category: supportCategorySchema,
  subject: z.string(),
  priority: z.enum(SUPPORT_PRIORITIES),
  status: supportStatusSchema,
  assigned_admin: z.string().nullable(),
  unread: z.number(),
  created_at: z.string().nullable(),
  updated_at: z.string().nullable(),
})
const adminMessageSchema = supportMessageSchema.extend({ is_internal_note: z.boolean(), sender: z.string().nullable() })
const detailSchema = summarySchema.extend({
  next_statuses: z.array(supportStatusSchema),
  first_response_at: z.string().nullable(),
  resolved_at: z.string().nullable(),
  closed_at: z.string().nullable(),
  assigned_admin_id: z.string().nullable(),
  assignees: z.array(z.object({ id: z.string(), name: z.string() })),
  person: z.object({
    id: z.string().nullable(), name: z.string().nullable(), email: z.string().nullable(), status: z.string().nullable(), joined_at: z.string().nullable(), tickets: z.number(),
    businesses: z.array(z.object({ id: z.string(), name: z.string(), status: z.string() })),
  }),
  messages: z.array(adminMessageSchema),
  has_earlier: z.boolean(),
  history: z.array(z.object({ action: z.string(), actor: z.string().nullable(), from: z.string().nullable(), to: z.string().nullable(), created_at: z.string().nullable() })),
})
const pageSchema = z.object({
  data: z.array(summarySchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})
const statsSchema = z.object({
  total: z.number(),
  by_status: z.record(supportStatusSchema, z.number()),
  unassigned: z.number(),
  average_first_response_seconds: z.number().nullable(),
  average_resolution_seconds: z.number().nullable(),
})

export type SupportTicket = z.infer<typeof summarySchema>
export type SupportTicketDetail = z.infer<typeof detailSchema>
export type SupportStats = z.infer<typeof statsSchema>
/** Empty values are left out; without a status the server lists what needs an answer. */
export type SupportFilters = Partial<Record<'status' | 'category' | 'priority' | 'from' | 'to' | 'q' | 'sort' | 'direction', string>>
export const adminSupportKey = ['admin', 'support'] as const

const path = (id: string) => `/admin/support/${encodeURIComponent(id)}`

export async function listSupport(filters: SupportFilters = {}, page = 1) {
  try {
    return pageSchema.parse((await api.get('/admin/support', { params: { ...filters, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function getSupportStats(): Promise<SupportStats> {
  try {
    return z.object({ data: statsSchema }).parse((await api.get('/admin/support/stats')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function getSupportTicket(id: string, before?: string): Promise<SupportTicketDetail> {
  try {
    return z.object({ data: detailSchema }).parse((await api.get(path(id), { params: { before } })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

/** `then`: the status after the answer. */
export async function replySupport(id: string, body: string, files: File[], then: 'waiting_for_customer' | 'in_progress'): Promise<void> {
  try {
    await api.post(`${path(id)}/messages`, supportBody({ body, status: then }, files), { timeout: UPLOAD_TIMEOUT })
  } catch (error) {
    throw toApiError(error)
  }
}

/** Only admins ever see it. */
export async function noteSupport(id: string, body: string, files: File[]): Promise<void> {
  try {
    await api.post(`${path(id)}/notes`, supportBody({ body }, files), { timeout: UPLOAD_TIMEOUT })
  } catch (error) {
    throw toApiError(error)
  }
}

/** One change at a time. `seen`: the newest message on screen; the server refuses to finish a ticket when a newer one came in. */
export async function updateSupport(id: string, change: { status: SupportStatus; seen?: string } | { priority: SupportPriority } | { assigned_admin: string | null }): Promise<void> {
  try {
    await api.patch(path(id), change)
  } catch (error) {
    throw toApiError(error)
  }
}

import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const userSchema = z.object({
  id: z.string(), name: z.string(), email: z.string(), roles: z.array(z.string()), status: z.enum(['active', 'suspended', 'deactivated']),
  created_at: z.string().nullable(), last_login_at: z.string().nullable(), can_change_status: z.boolean(),
})
const userDetailSchema = userSchema.extend({
  businesses: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string(), status: z.string() })),
  inquiries_count: z.number(),
  event_requests_count: z.number(),
  history: z.array(z.object({ action: z.string(), reason: z.string().nullable(), actor: z.string().nullable(), created_at: z.string().nullable() })),
})
const pageSchema = z.object({
  data: z.array(userSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})
export type AdminUser = z.infer<typeof userSchema>
export type AdminUserDetail = z.infer<typeof userDetailSchema>
export type UserFilters = { q: string; role: string; status: string; page: number }

export const adminUsersKey = ['admin', 'users'] as const
export const USER_ROLE_LABEL: Record<string, string> = { customer: 'Customer', supplier: 'Supplier', admin: 'Admin', super_admin: 'Super admin' }

async function detail(request: Promise<{ data: unknown }>): Promise<AdminUserDetail> {
  try {
    return z.object({ data: userDetailSchema }).parse((await request).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function listUsers({ q, role, status, page }: UserFilters) {
  try {
    return pageSchema.parse((await api.get('/admin/users', { params: { q: q || undefined, role: role || undefined, status: status || undefined, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Opening an account is audited, so call this only when the admin asks for it. */
export const getUser = (id: string) => detail(api.get(`/admin/users/${encodeURIComponent(id)}`))

export const changeUserStatus = (id: string, action: 'suspend' | 'reinstate', reason: string, unpublishBusinesses = false) =>
  detail(api.post(`/admin/users/${encodeURIComponent(id)}/${action}`, { reason, ...(unpublishBusinesses && { unpublish_businesses: true }) }))

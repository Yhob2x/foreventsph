import type { Me } from '@/lib/auth/api'

export const ADMIN_ROLES = ['admin', 'super_admin'] as const

/** UX only: the API checks the `taxonomy.manage` permission on every admin request. */
export function isAdmin(me: Me | null | undefined): boolean {
  return !!me && me.roles.some((role) => (ADMIN_ROLES as readonly string[]).includes(role))
}

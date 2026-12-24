import type { Me } from '@/lib/auth/api'

export const ADMIN_ROLES = ['admin', 'super_admin'] as const

/** Whether an admin page link is shown. UX only: Plans is for super admins, and the server guards the page and its data. */
export const canOpen = (me: Me | null | undefined, path: string) => path !== '/admin/plans' || (me?.permissions.includes('plans.manage') ?? false)

/** UX only: the API checks the `taxonomy.manage` permission on every admin request. */
export function isAdmin(me: Me | null | undefined): boolean {
  return !!me && me.roles.some((role) => (ADMIN_ROLES as readonly string[]).includes(role))
}

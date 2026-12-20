function isSafePath(value: string, area: string): boolean {
  return value.startsWith(area) && !value.startsWith('//') && !value.includes('\\')
}

/** Only same-app supplier paths are accepted as a post-login redirect (no open redirects). */
export function safeSupplierRedirect(value: string | null): string {
  return value && isSafePath(value, '/supplier') ? value : '/supplier/profile'
}

/** Only same-app admin paths (never /admin/login itself) are accepted after an admin signs in. */
export function safeAdminRedirect(value: string | null): string {
  return value && isSafePath(value, '/admin') && !value.startsWith('/admin/login') ? value : '/admin'
}

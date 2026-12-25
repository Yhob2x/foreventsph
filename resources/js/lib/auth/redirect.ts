/** Browsers drop tabs and line breaks from addresses, so "/<tab>/evil.example" would leave the app. */
function isSafePath(value: string, area: string): boolean {
  return value.startsWith(area) && !value.startsWith('//') && ![...value].some((char) => char === '\\' || char <= ' ')
}

/** Only same-app supplier paths are accepted as a post-login redirect (no open redirects). */
export function safeSupplierRedirect(value: string | null): string {
  return value && isSafePath(value, '/supplier') ? value : '/supplier/profile'
}

/** Only same-app admin paths (never /admin/login itself) are accepted after an admin signs in. */
export function safeAdminRedirect(value: string | null): string {
  return value && isSafePath(value, '/admin') && !value.startsWith('/admin/login') ? value : '/admin'
}

/** The plan invitation a new business account came from, or null: it ends there after the welcome step. */
export function planInviteRedirect(value: string | null): string | null {
  return value && isSafePath(value, '/event-plans/invite/') ? value : null
}

/** Customers return to any same-app page except the supplier and admin areas. */
export function safeCustomerRedirect(value: string | null): string {
  // `/suppliers/…` public profiles are allowed (Save after sign-in returns there, WP-2.2).
  const area = (value ?? '').split(/[/?#]/)[1]
  return value && isSafePath(value, '/') && area !== 'admin' && area !== 'supplier' ? value : '/'
}

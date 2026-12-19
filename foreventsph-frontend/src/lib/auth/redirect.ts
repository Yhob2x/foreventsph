/** Only same-app supplier paths are accepted as a post-login redirect (no open redirects). */
export function safeSupplierRedirect(value: string | null): string {
  if (value && value.startsWith('/supplier') && !value.startsWith('//') && !value.includes('\\')) {
    return value
  }
  return '/supplier'
}

import { api, ensureCsrfCookie, toApiError } from '@/lib/api'

/** Appreciate a portfolio photo, or take it back (WP-2.3). Idempotent on the server. */
export async function setAppreciated(itemId: string, on: boolean): Promise<void> {
  try {
    await ensureCsrfCookie()
    const path = `/me/appreciations/${encodeURIComponent(itemId)}`
    await (on ? api.put(path) : api.delete(path))
  } catch (error) {
    throw toApiError(error)
  }
}

/** Count a view of a photo opened in the viewer (WP-2.3). Best effort: a failed count never bothers the visitor. */
export async function recordView(itemId: string): Promise<void> {
  try {
    await ensureCsrfCookie()
    await api.post(`/portfolio/${encodeURIComponent(itemId)}/views`)
  } catch {
    // ignored on purpose
  }
}

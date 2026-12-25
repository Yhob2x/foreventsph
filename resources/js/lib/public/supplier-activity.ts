import { api, ensureCsrfCookie } from '@/lib/api'
import { searchTokenFor } from '@/lib/public/search-session'

/** Count a public profile view or a Messenger open for the supplier's dashboard (WP-2.8). Best effort: failures are silent. */
async function record(slug: string, kind: 'views' | 'contact-clicks', body?: { ref?: string; place?: string; search?: string }): Promise<void> {
  try {
    await ensureCsrfCookie()
    await api.post(`/suppliers/${encodeURIComponent(slug)}/${kind}`, body)
  } catch {
    // ignored on purpose
  }
}

/** `place`: the paid place it was opened from (WP-4.9), or '' when only that is known; it counts for the supplier but not in the rankings. A visit from the last search's results is counted for that search. */
export const recordProfileView = (slug: string, place?: string) => record(slug, 'views', { ...(place === undefined ? {} : { ref: 'featured', place: place || undefined }), search: searchTokenFor(slug) })
export const recordContactClick = (slug: string) => record(slug, 'contact-clicks')


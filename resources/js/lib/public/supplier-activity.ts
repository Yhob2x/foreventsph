import { api, ensureCsrfCookie } from '@/lib/api'

/** Count a public profile view or a Messenger open for the supplier's dashboard (WP-2.8). Best effort: failures are silent. */
async function record(slug: string, kind: 'views' | 'contact-clicks', body?: { ref: string }): Promise<void> {
  try {
    await ensureCsrfCookie()
    await api.post(`/suppliers/${encodeURIComponent(slug)}/${kind}`, body)
  } catch {
    // ignored on purpose
  }
}

/** `featured`: opened from a paid place, so it counts for the supplier but not in the rankings. */
export const recordProfileView = (slug: string, featured = false) => record(slug, 'views', featured ? { ref: 'featured' } : undefined)
export const recordContactClick = (slug: string) => record(slug, 'contact-clicks')


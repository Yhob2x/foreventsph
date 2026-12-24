import { api, ensureCsrfCookie } from '@/lib/api'

/** Count a public profile view or a Messenger open for the supplier's dashboard (WP-2.8). Best effort: failures are silent. */
async function record(slug: string, kind: 'views' | 'contact-clicks'): Promise<void> {
  try {
    await ensureCsrfCookie()
    await api.post(`/suppliers/${encodeURIComponent(slug)}/${kind}`)
  } catch {
    // ignored on purpose
  }
}

export const recordProfileView = (slug: string) => record(slug, 'views')
export const recordContactClick = (slug: string) => record(slug, 'contact-clicks')


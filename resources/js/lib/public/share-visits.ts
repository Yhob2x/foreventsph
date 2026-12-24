import { api, ensureCsrfCookie } from '@/lib/api'

export const SHARE_REFS = ['share-rank', 'share-bestof', 'share-profile', 'share-badge'] as const
export type ShareRef = (typeof SHARE_REFS)[number]
export const isShareRef = (ref: string | null): ref is ShareRef => SHARE_REFS.includes(ref as ShareRef)

/** A visit that came through a shared link (`?ref=share-…`); counted privately for the supplier. Best effort. */
export async function recordShareVisit(slug: string, ref: ShareRef): Promise<void> {
  try {
    await ensureCsrfCookie()
    await api.post(`/suppliers/${encodeURIComponent(slug)}/share-visits`, { ref })
  } catch {
    // ignored on purpose
  }
}

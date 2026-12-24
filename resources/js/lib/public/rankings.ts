/** Props the server sends to the rankings pages (RankingController). No view or appreciation counts: ranks and public fields only. */
export type RankingEntry = {
  rank: number
  slug: string
  name: string
  category: string | null
  town: string | null
  logo_url: string | null
  photos: string[]
}

export type RankingListKey = 'top' | 'rising' | 'most-viewed' | 'most-engaged'

/** `rules`: one plain sentence each; the first says what is ranked. */
export type RankingListSummary = { key: RankingListKey; title: string; rules: string[] }

export type Place = { slug: string; name: string }

export const rankingUrl = (list: RankingListKey, query: { category?: string; town?: string } = {}) => {
  const search = new URLSearchParams(Object.entries(query).filter(([, value]) => !!value) as [string, string][]).toString()
  return `/rankings/${list}${search ? `?${search}` : ''}`
}

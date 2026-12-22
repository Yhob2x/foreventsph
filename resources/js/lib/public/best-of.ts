import { getFeed } from '@/lib/public/feed'

/** "Best of foreventsPh" admin picks, newest pick first (WP-2.4). Own module so tests can stub it once. */
export function getBestOf(cursor: string | null, perPage: number) {
  return getFeed('', cursor, { curated: true, perPage })
}

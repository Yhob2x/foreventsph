import type { Guide } from '@/lib/public/guides'
import { cn } from '@/lib/utils'

/** What a guide is about, in the site's own words for events, services and towns. */
export function GuideTopics({ guide, className }: { guide: Guide; className?: string }) {
  const topics = [guide.event_type, guide.category, guide.location].filter((topic) => topic !== null)
  if (topics.length === 0) return null
  return <ul aria-label="About" className={cn('flex flex-wrap gap-2 text-sm', className)}>{topics.map((topic) => <li key={topic.slug} className="rounded-full bg-muted px-3 py-1">{topic.name}</li>)}</ul>
}

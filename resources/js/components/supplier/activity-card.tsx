import { useQuery } from '@tanstack/react-query'
import { ChevronDownIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { formatDate } from '@/lib/admin/format'
import { toApiError } from '@/lib/api'
import { getPoints, pointsKey } from '@/lib/supplier/points-api'

const weeks = (count: number) => `${count} ${count === 1 ? 'week' : 'weeks'}`

/**
 * Private points and weekly streak (owner decision 2026-12-24). Only the supplier sees it; it never changes search,
 * rankings, badges, levels or plan. Calm by design: no leaderboard, no countdown, no "don't lose your streak".
 */
export function ActivityCard({ businessId }: { businessId: string }) {
  const query = useQuery({ queryKey: pointsKey(businessId), queryFn: () => getPoints(businessId) })

  let body
  if (!query.data) body = query.isError ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <SkeletonPanel label="Loading your activity…" />
  else {
    const { total, this_week: thisWeek, current_streak: current, best_streak: best, recent } = query.data
    const stats = [
      { label: 'Total points', value: String(total) },
      { label: 'This week', value: String(thisWeek) },
      { label: 'Weekly streak', value: weeks(current) },
      { label: 'Best streak', value: weeks(best) },
    ]
    body = (
      <div className="grid gap-5 rounded-xl border border-border p-4 sm:p-6">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt className="text-sm text-muted-foreground">{stat.label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
        {recent.length === 0
          ? <p className="text-sm text-muted-foreground">No points yet. They come from things you do, like adding work or answering inquiries.</p>
          : (
            <details className="group">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium hover:text-foreground [&::-webkit-details-marker]:hidden">
                Recent points<ChevronDownIcon aria-hidden="true" className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <ul aria-label="Recent points" className="divide-y divide-border border-t border-border">
                {recent.map((event, index) => (
                  <li key={`${index}-${event.kind}`} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                    <span>{event.description}<span className="block text-xs text-muted-foreground">{formatDate(event.occurred_at)}</span></span>
                    <span className="shrink-0 font-medium tabular-nums">+{event.points}</span>
                  </li>
                ))}
              </ul>
            </details>
            )}
      </div>
    )
  }
  return (
    <section aria-labelledby="activity-heading" className="mt-8">
      <h3 id="activity-heading" className="mb-3 text-lg font-medium">Activity</h3>
      {body}
    </section>
  )
}

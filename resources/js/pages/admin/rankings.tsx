import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { BusinessPicker, type PickedBusiness } from '@/components/admin/business-picker'
import { EmptyState } from '@/components/admin/list-states'
import { SkeletonPanel } from '@/components/skeletons'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { excludeFromRankings, getRankingReview, rankingReviewKey, restoreToRankings } from '@/lib/admin/rankings-api'
import { formatDate } from '@/lib/admin/format'
import { reviewRequestsKey } from '@/lib/admin/review-requests-api'
import { toast } from '@/lib/toast'

/**
 * Rankings review (owner request 2026-12-24): sudden jumps in counted appreciations flagged hourly, and businesses left
 * out of public rankings after confirmed abuse. Nothing is removed automatically; every change needs a reason.
 */
export function AdminRankingsPage() {
  usePageTitle('Rankings review')
  const client = useQueryClient()
  const review = useQuery({ queryKey: rankingReviewKey, queryFn: getRankingReview })
  const [picked, setPicked] = useState<PickedBusiness | null>(null)
  const [pending, setPending] = useState<{ action: 'exclude'; slug: string; name: string } | { action: 'restore'; id: string; name: string } | null>(null)
  const decide = useMutation({
    mutationFn: ({ target, reason }: { target: NonNullable<typeof pending>; reason: string }) =>
      target.action === 'exclude' ? excludeFromRankings(target.slug, reason) : restoreToRankings(target.id, reason),
    onSuccess: (data, { target }) => {
      client.setQueryData(rankingReviewKey, data)
      setPending(null)
      setPicked(null)
      toast(target.action === 'exclude' ? `${target.name} is left out of rankings.` : `${target.name} counts in rankings again.`)
    },
    onSettled: () => void client.invalidateQueries({ queryKey: reviewRequestsKey }),
  })
  const start = (target: NonNullable<typeof pending>) => {
    decide.reset()
    setPending(target)
  }
  const excluding = pending?.action === 'exclude'

  return (
    <AdminPage title="Rankings review" intro="Public rankings count real activity only. Review flagged jumps; leave a business out only after confirming abuse. Every change is audited.">
      {review.isPending && <><SkeletonPanel label="Loading flagged jumps…" lines={2} /><SkeletonPanel label="Loading businesses left out…" lines={2} /></>}
      {review.isError && <FormAlert error={toApiError(review.error)} onRetry={() => void review.refetch()} />}
      {review.data && (
        <>
          <section aria-labelledby="flags-heading" className="grid gap-3">
            <h2 id="flags-heading" className="font-semibold">Flagged jumps, last 60 days</h2>
            {review.data.flags.length === 0 ? <EmptyState>No jumps flagged.</EmptyState> : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {review.data.flags.map((flag) => (
                  <li key={flag.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                    <span className="min-w-0 break-words">
                      <a href={`/suppliers/${encodeURIComponent(flag.supplier.slug)}`} target="_blank" rel="noreferrer" className="font-medium text-brand-strong underline">{flag.supplier.name}</a>
                      <span className="block text-muted-foreground">Week of {formatDate(flag.week)}: {flag.counted_this_week} counted, previous weekly average {flag.previous_weekly_average}{flag.supplier.excluded_at ? ' · already left out' : ''}</span>
                    </span>
                    {!flag.supplier.excluded_at && <Button variant="outline" className="h-11" aria-label={`Leave out ${flag.supplier.name}`} onClick={() => start({ action: 'exclude', slug: flag.supplier.slug, name: flag.supplier.name })}>Leave out</Button>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="excluded-heading" className="grid gap-3">
            <h2 id="excluded-heading" className="font-semibold">Left out of rankings</h2>
            {review.data.excluded.length === 0 ? <EmptyState>No business is left out.</EmptyState> : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {review.data.excluded.map((supplier) => (
                  <li key={supplier.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                    <span className="min-w-0 break-words"><span className="font-medium">{supplier.name}</span><span className="block text-muted-foreground">{supplier.reason}{supplier.excluded_at && ` · Since ${formatDate(supplier.excluded_at)}`}</span></span>
                    <Button variant="outline" className="h-11" aria-label={`Restore ${supplier.name}`} onClick={() => start({ action: 'restore', id: supplier.id, name: supplier.name })}>Restore</Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="leave-out-heading" className="grid max-w-xl gap-3 rounded-lg border border-border p-4">
            <h2 id="leave-out-heading" className="font-semibold">Leave a business out of rankings</h2>
            <BusinessPicker id="ranking-business" value={picked} onChange={setPicked} />
            <Button variant="outline" className="h-11 w-fit" disabled={!picked} aria-describedby={picked ? undefined : 'leave-out-hint'} onClick={() => picked && start({ action: 'exclude', ...picked })}>Leave out</Button>
            {!picked && <p id="leave-out-hint" className="text-sm text-muted-foreground">Choose a business first.</p>}
          </section>
        </>
      )}
      <ReasonDialog
        open={pending !== null}
        title={excluding ? 'Leave out of rankings' : 'Restore to rankings'}
        description={<>
          <span className="mb-1 block font-medium text-foreground">{pending?.name}</span>
          {excluding ? 'It no longer appears in public rankings. Its profile and search results do not change. The supplier reads this reason and can ask for a review, so do not name who reported it.' : 'It can appear in public rankings again. The supplier is told. Only admins see this reason.'}
        </>}
        label="Reason"
        maxLength={500}
        confirmLabel={excluding ? 'Leave out' : 'Restore'}
        destructive={excluding}
        pending={decide.isPending}
        error={decide.isError ? toApiError(decide.error) : null}
        onConfirm={(reason) => pending && decide.mutate({ target: pending, reason })}
        onClose={() => setPending(null)}
      />
    </AdminPage>
  )
}

export default AdminRankingsPage

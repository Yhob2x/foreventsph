import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { EmptyState, LoadingRows } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { excludeFromRankings, getRankingReview, rankingReviewKey, restoreToRankings } from '@/lib/admin/rankings-api'

/**
 * Rankings review (owner request 2026-12-24): sudden jumps in counted appreciations flagged hourly, and businesses left
 * out of public rankings after confirmed abuse. Nothing is removed automatically; every change needs a reason.
 */
export function AdminRankingsPage() {
  usePageTitle('Rankings review')
  const client = useQueryClient()
  const review = useQuery({ queryKey: rankingReviewKey, queryFn: getRankingReview })
  const [slug, setSlug] = useState('')
  const [reason, setReason] = useState('')
  const done = (data: Awaited<ReturnType<typeof getRankingReview>>) => { client.setQueryData(rankingReviewKey, data); setSlug(''); setReason('') }
  const exclude = useMutation({ mutationFn: () => excludeFromRankings(slug.trim(), reason.trim()), onSuccess: done })
  const restore = useMutation({ mutationFn: (id: string) => restoreToRankings(id, reason.trim()), onSuccess: done })
  const submit = (event: FormEvent) => { event.preventDefault(); exclude.mutate() }

  return (
    <AdminPage title="Rankings review" intro="Public rankings count real activity only. Review flagged jumps; leave a business out only after confirming abuse. Every change is audited.">
      {review.isPending && <LoadingRows label="Loading…" />}
      {review.isError && <FormAlert error={toApiError(review.error)} onRetry={() => void review.refetch()} />}

      <form onSubmit={submit} className="grid max-w-xl gap-3 rounded-xl border border-border p-4">
        <h2 className="font-semibold">Leave a business out of rankings</h2>
        <div className="grid gap-1.5"><Label htmlFor="ranking-slug">Profile address (slug)</Label><Input id="ranking-slug" value={slug} onChange={(e) => setSlug(e.target.value)} required /></div>
        <div className="grid gap-1.5"><Label htmlFor="ranking-reason">Reason (also used to restore)</Label><Input id="ranking-reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} maxLength={500} /></div>
        {(exclude.isError || restore.isError) && <FormAlert error={toApiError(exclude.error ?? restore.error)} />}
        <Button type="submit" className="h-11 w-fit" disabled={exclude.isPending}>Leave out</Button>
      </form>

      {review.data && (
        <>
          <section aria-labelledby="flags-heading" className="grid gap-3">
            <h2 id="flags-heading" className="font-semibold">Flagged jumps, last 60 days</h2>
            {review.data.flags.length === 0 ? <EmptyState>No jumps flagged.</EmptyState> : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {review.data.flags.map((flag) => (
                  <li key={flag.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                    <span>
                      <a href={`/suppliers/${encodeURIComponent(flag.supplier.slug)}`} className="font-medium underline">{flag.supplier.name}</a>
                      <span className="block text-muted-foreground">Week of {flag.week}: {flag.counted_this_week} counted, previous weekly average {flag.previous_weekly_average}{flag.supplier.excluded_at ? ' · left out' : ''}</span>
                    </span>
                    {!flag.supplier.excluded_at && <Button variant="outline" className="h-11" onClick={() => setSlug(flag.supplier.slug)}>Use in form</Button>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="excluded-heading" className="grid gap-3">
            <h2 id="excluded-heading" className="font-semibold">Left out of rankings</h2>
            {review.data.excluded.length === 0 ? <EmptyState>No business is left out.</EmptyState> : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {review.data.excluded.map((supplier) => (
                  <li key={supplier.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                    <span><span className="font-medium">{supplier.name}</span><span className="block text-muted-foreground">{supplier.reason}</span></span>
                    <Button variant="outline" className="h-11" disabled={reason.trim().length < 5 || restore.isPending} onClick={() => restore.mutate(supplier.id)}>Restore</Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </AdminPage>
  )
}

export default AdminRankingsPage

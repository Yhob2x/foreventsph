import { Link } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { SkeletonCards, Updating } from '@/components/skeletons'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { isFirstLoad } from '@/lib/keep-previous'
import { toApiError } from '@/lib/api'
import { formatDateTime } from '@/lib/admin/format'
import { publicationReviewUrl } from '@/lib/admin/review-api'
import { listReviewRequests, refuseReviewRequest, reviewRequestsKey, type ReviewRequest } from '@/lib/admin/review-requests-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toast } from '@/lib/toast'

const TITLE: Record<string, string> = {
  business_unpublished: 'Business offline',
  business_suspended: 'Business suspended',
  photo_removed: 'Photo or video removed',
  offering_removed: 'Package or service taken offline',
  badge_removed: 'Badge removed',
  rankings_excluded: 'Left out of rankings',
  account_suspended: 'Account suspended',
}

/** Where the decision is undone; that also closes the request. */
function undoLink(request: ReviewRequest): { href: string; label: string } {
  if (request.type === 'rankings_excluded') return { href: '/admin/rankings', label: 'Open Rankings review' }
  if (request.user) return { href: `/admin/users?q=${encodeURIComponent(request.user.id)}`, label: 'Open Users' }
  return { href: `${publicationReviewUrl(request.supplier?.id ?? '')}${request.photo_id ? `&photo=${encodeURIComponent(request.photo_id)}` : ''}`, label: 'Open business' }
}

/** Requests to look at a decision again (O-05), longest waiting first. */
export function AdminReviewRequestsPage() {
  usePageTitle('Review requests')
  const client = useQueryClient()
  const { page, change } = useListParams()
  const [keeping, setKeeping] = useState<ReviewRequest | null>(null)
  const query = useQuery({ queryKey: [...reviewRequestsKey, page], queryFn: () => listReviewRequests(page), placeholderData: keepPreviousData })
  const refuse = useMutation({
    mutationFn: ({ id, answer }: { id: string; answer: string }) => refuseReviewRequest(id, answer),
    onSuccess: () => { setKeeping(null); toast('Answer sent. The decision stays.') },
    onSettled: () => void client.invalidateQueries({ queryKey: reviewRequestsKey }),
  })
  const who = (request: ReviewRequest) => request.supplier?.name ?? request.user?.name ?? 'Deleted'

  return (
    <AdminPage title="Review requests" intro="Suppliers and account holders who ask you to look at a decision again. Undo the decision on its own page, or keep it with an answer. If you can, let another admin answer than the one who decided.">
      {isFirstLoad(query) && <SkeletonCards label="Loading review requests…" className="xl:grid-cols-2" lines={5} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>No review requests are waiting.</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {query.data.data.map((request) => {
              const undo = undoLink(request)
              return (
                <li key={request.id} className="flex flex-col gap-2 rounded-lg border border-border p-4 text-sm break-words sm:p-5">
                  <h2 className="text-base font-semibold">{who(request)}</h2>
                  <p>{TITLE[request.type] ?? request.type}{request.about && `: ${request.about}`}</p>
                  <p className="text-muted-foreground">Decided by {request.decided_by ?? 'a former admin'} · {formatDateTime(request.decided_at)}</p>
                  <p className="whitespace-pre-line"><span className="font-medium">Reason given:</span> {request.reason}</p>
                  <blockquote className="rounded bg-muted px-3 py-2 whitespace-pre-line">{request.message}</blockquote>
                  <p className="text-muted-foreground">Asked {formatDateTime(request.sent_at)}</p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Button asChild size="lg"><Link href={undo.href} aria-label={`${undo.label}: ${who(request)}`}>{undo.label}</Link></Button>
                    <Button size="lg" variant="outline" aria-label={`Keep decision: ${who(request)}`} onClick={() => { refuse.reset(); setKeeping(request) }}>Keep decision</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['request', 'requests']} onPage={(next) => change({ page: String(next) })} />}
      <ReasonDialog
        open={keeping !== null}
        title="Keep decision"
        description={<><span className="mb-1 block font-medium text-foreground">{keeping && who(keeping)}</span>Nothing changes. They read your answer and cannot ask again about this decision. Do not name who reported it.</>}
        label="Answer"
        confirmLabel="Send answer"
        pending={refuse.isPending}
        error={refuse.isError ? toApiError(refuse.error) : null}
        onConfirm={(answer) => keeping && refuse.mutate({ id: keeping.id, answer })}
        onClose={() => setKeeping(null)}
      />
    </AdminPage>
  )
}

export default AdminReviewRequestsPage

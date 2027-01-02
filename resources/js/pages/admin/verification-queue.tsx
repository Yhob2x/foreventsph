import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from '@inertiajs/react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { SkeletonCards, SkeletonPanel, Updating } from '@/components/skeletons'
import { MIN_REASON, ReasonDialog } from '@/components/admin/reason-dialog'
import { SharedContacts } from '@/components/admin/shared-contacts'
import { StatusPill } from '@/components/admin/status-badge'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { QueueSearch } from '@/components/admin/queue-search'
import { isFirstLoad } from '@/lib/keep-previous'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { formatDateTime, humanize } from '@/lib/admin/format'
import {
  adminVerificationKey, decideVerification, deleteVerificationEvidence, downloadVerificationEvidence, getVerification, listVerifications, publicationReviewUrl,
  type VerificationDetail, type VerificationQueueItem,
} from '@/lib/admin/review-api'
import { leaveQueue, nextInQueue, useListParams } from '@/lib/admin/use-list-params'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

type Decision = 'approve' | 'request-info' | 'reject' | 'revoke'
const DONE: Record<Decision, string> = {
  approve: 'Verification approved.', 'request-info': 'Information requested.', reject: 'Evidence rejected.', revoke: 'Verification revoked.',
}
const STATUSES = [
  ['pending', 'Pending'], ['needs_info', 'Needs information'], ['verified', 'Verified'], ['rejected', 'Rejected'], ['revoked', 'Revoked'],
] as const
/** Both panes fit side by side (Tailwind `lg`). */
const isWide = () => !!window.matchMedia?.('(min-width: 1024px)').matches

/** The decision at the end of a submission. Keyed by record, so a reason never moves to another business. */
function DecisionForm({ record, pending, onDecide }: { record: VerificationDetail; pending: boolean; onDecide: (action: Decision, reason: string) => void }) {
  const [reason, setReason] = useState('')
  const [asked, setAsked] = useState(false)
  const [approving, setApproving] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const isVerified = record.status === 'verified'
  const missing = asked && reason.trim().length < MIN_REASON
  /** The buttons stay usable, so a click can say what is missing. */
  const withReason = (action: Decision) => {
    if (reason.trim().length >= MIN_REASON) return onDecide(action, reason.trim())
    setAsked(true)
    box.current?.focus()
  }

  return (
    <div className="grid gap-3 border-t border-border pt-5">
      <div className="grid gap-2 text-sm">
        <label htmlFor="verification-reason" className="font-medium">{isVerified ? 'Revocation reason' : 'Decision reason / feedback'}</label>
        <textarea ref={box} id="verification-reason" aria-describedby="verification-reason-hint" aria-invalid={missing} rows={3} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} className={textareaClass} />
        {missing && <p role="alert" className="font-medium text-destructive">Write a reason of at least {MIN_REASON} characters first.</p>}
        <p id="verification-reason-hint" className="text-muted-foreground">
          {isVerified ? 'Required to revoke' : 'Optional to approve. Required to request information or reject'}: at least {MIN_REASON} characters. The supplier sees this.
        </p>
      </div>
      {isVerified ? (
        <Button variant="destructive" size="lg" className="h-11 w-fit" disabled={pending} onClick={() => withReason('revoke')}>{pending ? 'Saving…' : 'Revoke verification'}</Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="lg" className="h-11 max-sm:w-full" disabled={pending} onClick={() => { setAsked(false); setApproving(true) }}>{pending ? 'Saving…' : 'Approve verification'}</Button>
          <Button size="lg" className="h-11 max-sm:flex-1" variant="outline" disabled={pending} onClick={() => withReason('request-info')}>Request information</Button>
          <Button size="lg" className="h-11 max-sm:flex-1" variant="destructive" disabled={pending} onClick={() => withReason('reject')}>Reject evidence</Button>
        </div>
      )}
      <ConfirmDialog
        open={approving}
        isSafe
        title={`Approve ${record.supplier.name ?? 'this business'}?`}
        description="The Verified badge shows on the public profile, and the supplier is told. You can revoke it later with a reason."
        confirmLabel="Approve"
        dismissLabel="Not yet"
        onConfirm={() => { setApproving(false); onDecide('approve', reason.trim()) }}
        onClose={() => setApproving(false)}
      />
    </div>
  )
}

export function AdminVerificationQueuePage() {
  usePageTitle('Verification review')
  const client = useQueryClient()
  const { params, page, change, filter } = useListParams()
  const status = params.get('status') ?? 'pending'
  const q = params.get('q') ?? ''
  const opened = params.get('open')
  const [removing, setRemoving] = useState<string | null>(null)
  // Without a search the key is the one of useAdminQueues, so the data is shared.
  const filters: Parameters<typeof listVerifications> = q ? [status, page, q] : [status, page]
  const listKey = [...adminVerificationKey, 'list', ...filters]
  const list = useQuery({ queryKey: listKey, queryFn: () => listVerifications(...filters), placeholderData: keepPreviousData })
  // Side by side, the first waiting submission is open from the start. On a phone the list comes first.
  const [wide] = useState(isWide)
  const first = wide && status === 'pending' && !q && !list.isPlaceholderData ? list.data?.data[0]?.id : undefined
  const selected = opened ?? first ?? null
  const detail = useQuery({ queryKey: [...adminVerificationKey, 'detail', selected], queryFn: () => getVerification(selected!), enabled: !!selected })
  const record = detail.data
  const decide = useMutation({
    mutationFn: ({ id, action, reason, seen }: { id: string; name: string; action: Decision; reason: string; seen: { name: string | null; facebook_url: string | null } }) => decideVerification(id, action, reason || undefined, seen),
    onSuccess: (_, { id, name, action }) => {
      // Revoking is not queue work: stay on the record.
      const queue = action === 'revoke' ? null : leaveQueue<VerificationQueueItem>(client, listKey, id)
      if (queue) change(queue.next ? { open: queue.next.id } : { open: '', page: '' }, { replace: true })
      toast(`${name}: ${DONE[action]}${queue ? nextInQueue(queue.next?.supplier.name, queue.left) : ''}`)
      // Reading a submission is written to the audit log, so the one that was left is not loaded again.
      void client.invalidateQueries({ queryKey: [...adminVerificationKey, 'detail', id], refetchType: queue ? 'none' : 'active' })
      void client.invalidateQueries({ queryKey: [...adminVerificationKey, 'list'] })
    },
    // Another admin may have decided it already.
    onError: () => void client.invalidateQueries({ queryKey: adminVerificationKey }),
  })
  const removeEvidence = useMutation({
    mutationFn: ({ evidenceId, reason }: { evidenceId: string; reason: string }) => deleteVerificationEvidence(selected!, evidenceId, reason),
    onSuccess: () => {
      setRemoving(null)
      toast('Evidence removed.')
      void client.invalidateQueries({ queryKey: adminVerificationKey })
    },
  })
  const download = useMutation({ mutationFn: downloadVerificationEvidence })

  // Focus follows a record that the admin opened (below `lg` it replaces the list), not the one that was open from the start.
  const heading = useRef<HTMLHeadingElement>(null)
  const loadedId = detail.data?.id
  useEffect(() => { if (loadedId && loadedId === opened) heading.current?.focus() }, [loadedId, opened])

  return (
    <AdminPage title="Verification review" intro="Review business-activity evidence and make an audited decision. Government IDs are not required.">
      {/* Above both panes, so the list and the details start level. */}
      <div className={cn('grid grid-cols-1 gap-4', opened && 'max-lg:hidden')}>
        <StatusChips label="Queue status" value={status} options={STATUSES} onChange={(value) => filter({ status: value })} />
        <FilterBar>
          <FilterField label="Search by business name">
            <QueueSearch value={q} onSearch={(text) => filter({ q: text })} />
          </FilterField>
        </FilterBar>
      </div>
      <div className={cn('grid grid-cols-1 items-start gap-6', (opened || list.data?.data.length !== 0) && 'lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]')}>
        <section aria-label="Submissions" className={cn('grid grid-cols-1 gap-3', opened && 'max-lg:hidden')}>
          {isFirstLoad(list) && <SkeletonCards label="Loading submissions…" count={4} className="gap-2" action={false} />}
          {list.isError && <FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} />}
          {!list.isPlaceholderData && list.data?.data.length === 0 && (
            <EmptyState action={q ? <Button variant="outline" className="h-11" onClick={() => filter({ q: '' })}>Clear the search</Button> : undefined}>
              {q ? 'No submissions with this status match that name.' : status === 'pending' ? 'Nothing is waiting for your review.' : 'No submissions with this status.'}
            </EmptyState>
          )}
          {list.data && list.data.data.length > 0 && (
            <Updating busy={list.isPlaceholderData}>
              <ul className="grid gap-2">
                {list.data.data.map((item) => (
                  <li key={item.id}>
                    <button type="button" aria-pressed={selected === item.id} onClick={() => change({ open: item.id })}
                      className={cn('grid w-full gap-1 rounded-lg border p-4 text-left text-sm transition-colors', selected === item.id ? 'border-primary bg-accent' : 'border-border hover:bg-accent/50')}>
                      <span className="text-base font-medium">{item.supplier.name}</span>
                      <span className="text-muted-foreground">{item.evidence_count} {item.evidence_count === 1 ? 'evidence item' : 'evidence items'}</span>
                      <span className="text-muted-foreground">{item.submitted_at ? `Sent ${formatDateTime(item.submitted_at)}` : 'Date unavailable'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Updating>
          )}
          {list.data && <Pagination meta={list.data.meta} page={page} noun={['submission', 'submissions']} onPage={(next) => change({ page: String(next), open: '' })} />}
        </section>

        <section aria-label="Submission details" className={cn('grid min-w-0 grid-cols-1 gap-4', !opened && 'max-lg:hidden')}>
          {opened && <Button variant="outline" className="h-11 w-fit lg:hidden" onClick={() => change({ open: '' })}>Back to submissions</Button>}
          {!selected && !!list.data?.data.length && <EmptyState>Select a submission to inspect its evidence and review it.</EmptyState>}
          {selected && detail.isPending && <SkeletonPanel label="Loading evidence…" lines={6} />}
          {detail.isError && <FormAlert error={toApiError(detail.error)} onRetry={() => void detail.refetch()} />}
          {record && (
            <div className="grid gap-6 rounded-lg border border-border p-4 sm:p-6">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">{record.supplier.name}</h2>
                  <StatusPill status={record.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{record.supplier.slug}{record.supplier.status && ` · Profile: ${humanize(record.supplier.status).toLowerCase()}`} · Sent {formatDateTime(record.submitted_at)}</p>
                {record.supplier.facebook_url && (
                  <p className="mt-1 text-sm">Facebook link: <a href={record.supplier.facebook_url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-brand-strong underline">{record.supplier.facebook_url}</a></p>
                )}
                <SharedContacts items={record.shared_contacts} />
                {record.supplier_note && (
                  <p className="mt-3 max-w-prose text-sm break-words whitespace-pre-line">
                    {/* An automatic new check never carries evidence; a supplier's own submission does. */}
                    {record.evidence.length > 0 && <span className="font-medium">Message from the supplier: </span>}{record.supplier_note}
                  </p>
                )}
                {!record.is_latest && <p className="mt-3 text-sm font-medium">This is an earlier submission. Only the newest one can be decided.</p>}
                {record.supplier.id && <p className="mt-3 text-sm"><Link href={publicationReviewUrl(record.supplier.id)} className="inline-flex min-h-11 items-center text-brand-strong underline">Open the profile review</Link></p>}
                {record.previous_id && <Button variant="outline" className="mt-3 h-11" onClick={() => change({ open: record.previous_id! })}>See the earlier submission</Button>}
              </div>
              <div className="grid gap-3">
                <h3 className="font-semibold">Submitted evidence</h3>
                {record.evidence.length === 0 && <p className="text-sm text-muted-foreground">No evidence items are attached.</p>}
                {record.evidence.length > 0 && (
                  <ul className="divide-y divide-border border-t border-border">
                    {record.evidence.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                        <div className="grid min-w-0 flex-1 basis-60 gap-2 text-sm">
                          <p className="font-medium">{humanize(item.type)}</p>
                          {item.note && <p className="break-words text-muted-foreground">{item.note}</p>}
                          {item.url && <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-brand-strong underline">{item.url}</a>}
                          {item.download_url && <p className="break-all text-muted-foreground">{item.file_name ?? 'File'}{item.mime_type && ` (${item.mime_type})`}</p>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {item.download_url && <Button variant="outline" size="sm" className={rowButtonClass} disabled={download.isPending} aria-label={`Download ${item.file_name ?? 'file'}`} onClick={() => download.mutate({ url: item.download_url!, name: `${record.supplier.slug ?? 'business'}-${item.file_name ?? 'evidence'}` })}>Download</Button>}
                          <Button variant="destructive" size="sm" className={rowButtonClass} aria-label={`Remove evidence: ${humanize(item.type)}`} onClick={() => { removeEvidence.reset(); setRemoving(item.id) }}>Remove</Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {download.isError && <FormAlert error={toApiError(download.error)} />}
              </div>
              {record.decision_reason && <p className="text-sm break-words"><span className="font-medium">Previous decision:</span> {record.decision_reason}</p>}
              {/* Outside the form: after "no longer awaiting review" the reloaded record may have no form left. */}
              {decide.isError && decide.variables?.id === record.id && <FormAlert error={withFieldMessage(decide.error)} />}
              {record.is_latest && ['pending', 'needs_info', 'verified'].includes(record.status) && (
                <DecisionForm key={record.id} record={record} pending={decide.isPending}
                  onDecide={(action, reason) => decide.mutate({ id: record.id, name: record.supplier.name ?? 'This business', action, reason, seen: { name: record.supplier.name, facebook_url: record.supplier.facebook_url } })} />
              )}
            </div>
          )}
        </section>
      </div>
      <ReasonDialog
        open={removing !== null}
        title="Remove evidence"
        description={`This evidence item from ${record?.supplier.name ?? 'the supplier'} is removed from the submission. The reason goes to the audit log.`}
        label="Reason"
        confirmLabel="Remove evidence"
        destructive
        pending={removeEvidence.isPending}
        error={removeEvidence.isError ? toApiError(removeEvidence.error) : null}
        onConfirm={(text) => removing && removeEvidence.mutate({ evidenceId: removing, reason: text })}
        onClose={() => setRemoving(null)}
      />
    </AdminPage>
  )
}

export default AdminVerificationQueuePage

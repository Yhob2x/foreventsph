import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from '@inertiajs/react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { EmptyState, Notice, Pagination } from '@/components/admin/list-states'
import { SkeletonCards, SkeletonPanel, Updating } from '@/components/skeletons'
import { MIN_REASON, ReasonDialog } from '@/components/admin/reason-dialog'
import { SharedContacts } from '@/components/admin/shared-contacts'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { QueueSearch } from '@/components/admin/queue-search'
import { useSearchParams } from '@/hooks/use-search-params'
import { isFirstLoad } from '@/lib/keep-previous'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { formatDateTime, humanize } from '@/lib/admin/format'
import {
  adminVerificationKey, decideVerification, deleteVerificationEvidence, downloadVerificationEvidence, getVerification, listVerifications, publicationReviewUrl,
} from '@/lib/admin/review-api'
import { cn } from '@/lib/utils'

type Decision = 'approve' | 'request-info' | 'reject' | 'revoke'
const DONE: Record<Decision, string> = {
  approve: 'Verification approved.', 'request-info': 'Information requested.', reject: 'Evidence rejected.', revoke: 'Verification revoked.',
}

export function AdminVerificationQueuePage() {
  usePageTitle('Verification review')
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'pending'
  const q = params.get('q') ?? ''
  const page = Number(params.get('page')) || 1
  const selected = params.get('open')
  const [reason, setReason] = useState('')
  const [done, setDone] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  // Without a search the key is the one of useAdminQueues, so the data is shared.
  const filters: Parameters<typeof listVerifications> = q ? [status, page, q] : [status, page]
  const list = useQuery({ queryKey: [...adminVerificationKey, 'list', ...filters], queryFn: () => listVerifications(...filters), placeholderData: keepPreviousData })
  const detail = useQuery({ queryKey: [...adminVerificationKey, 'detail', selected], queryFn: () => getVerification(selected!), enabled: !!selected })
  const record = detail.data
  const decide = useMutation({
    mutationFn: (action: Decision) => decideVerification(selected!, action, reason.trim() || undefined, { name: record!.supplier.name, facebook_url: record!.supplier.facebook_url }),
    onSuccess: (_, action) => {
      setReason('')
      setDone(DONE[action])
    },
    // Also after a refusal: another admin may have decided it already.
    onSettled: () => void client.invalidateQueries({ queryKey: adminVerificationKey }),
  })
  const removeEvidence = useMutation({
    mutationFn: ({ evidenceId, reason }: { evidenceId: string; reason: string }) => deleteVerificationEvidence(selected!, evidenceId, reason),
    onSuccess: () => {
      setRemoving(null)
      setDone('Evidence removed.')
      void client.invalidateQueries({ queryKey: adminVerificationKey })
    },
  })
  const download = useMutation({ mutationFn: downloadVerificationEvidence })
  /** Opening a record or a page adds a history entry, so Back works; a filter replaces it and starts at page 1. */
  const go = (changes: Record<string, string>, options?: { replace: boolean }) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    setParams(next, options)
    setReason('')
    setDone('')
    decide.reset()
    download.reset()
  }

  const filter = (key: string, value: string) => go({ [key]: value, page: '', open: '' }, { replace: true })

  // Below `lg` the detail replaces the list, so focus follows it.
  const heading = useRef<HTMLHeadingElement>(null)
  const loadedId = detail.data?.id
  useEffect(() => { if (loadedId) heading.current?.focus() }, [loadedId])

  const tooShort = reason.trim().length < MIN_REASON

  return (
    <AdminPage title="Verification review" intro="Review business-activity evidence and make an audited decision. Government IDs are not required.">
      {/* Above both panes, so the list and the details start level. */}
      <div className={cn(selected && 'max-lg:hidden')}>
        <FilterBar>
          <FilterField label="Search by business name">
            <QueueSearch value={q} onSearch={(text) => filter('q', text)} />
          </FilterField>
          <FilterField label="Queue status">
            <select value={status} onChange={(event) => filter('status', event.target.value)} className={controlClass}>
              <option value="pending">Pending</option>
              <option value="needs_info">Needs information</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
              <option value="revoked">Revoked</option>
            </select>
          </FilterField>
        </FilterBar>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]">
        <section aria-label="Submissions" className={cn('grid gap-3', selected && 'max-lg:hidden')}>
          {isFirstLoad(list) && <SkeletonCards label="Loading submissions…" count={4} className="gap-2" action={false} />}
          {list.isError && <FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} />}
          {!list.isPlaceholderData && list.data?.data.length === 0 && <EmptyState>{q ? 'No submissions with this status match that name.' : 'No submissions with this status.'}</EmptyState>}
          {list.data && list.data.data.length > 0 && (
            <Updating busy={list.isPlaceholderData}>
              <ul className="grid gap-2">
                {list.data.data.map((item) => (
                  <li key={item.id}>
                    <button type="button" aria-pressed={selected === item.id} onClick={() => { if (selected !== item.id) go({ open: item.id }) }}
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
          {list.data && <Pagination meta={list.data.meta} page={page} noun={['submission', 'submissions']} onPage={(next) => go({ page: String(next), open: '' })} />}
        </section>

        <section aria-label="Submission details" className={cn('grid min-w-0 gap-4', !selected && 'max-lg:hidden')}>
          {selected && <Button variant="outline" className="h-11 w-fit lg:hidden" onClick={() => go({ open: '' })}>Back to submissions</Button>}
          <Notice>{done}</Notice>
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
                  <p className="mt-1 text-sm">Facebook Page: <a href={record.supplier.facebook_url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-brand-strong underline">{record.supplier.facebook_url}</a></p>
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
                {record.previous_id && <Button variant="outline" className="mt-3 h-11" onClick={() => go({ open: record.previous_id! })}>See the earlier submission</Button>}
              </div>
              <div className="grid gap-3">
                <h3 className="font-semibold">Submitted evidence</h3>
                {record.evidence.length === 0 && <p className="text-sm text-muted-foreground">No evidence items are attached.</p>}
                {record.evidence.length > 0 && (
                  <ul className="divide-y divide-border border-t border-border">
                    {record.evidence.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                        <div className="grid min-w-0 flex-1 basis-60 gap-1 text-sm">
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
              {decide.isError && <FormAlert error={withFieldMessage(decide.error)} />}
              {record.is_latest && ['pending', 'needs_info', 'verified'].includes(record.status) && (
                <div className="grid gap-3 border-t border-border pt-5">
                  <div className="grid gap-1.5 text-sm">
                    <label htmlFor="verification-reason" className="font-medium">{record.status === 'verified' ? 'Revocation reason' : 'Decision reason / feedback'}</label>
                    <textarea id="verification-reason" aria-describedby="verification-reason-hint" rows={3} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} className={textareaClass} />
                    <p id="verification-reason-hint" className="text-muted-foreground">
                      {record.status === 'verified' ? 'Required to revoke' : 'Optional to approve. Required to request information or reject'}: at least {MIN_REASON} characters. The supplier sees this.
                    </p>
                  </div>
                  {record.status === 'verified' ? (
                    <Button variant="destructive" size="lg" className="w-fit" disabled={decide.isPending || tooShort} onClick={() => decide.mutate('revoke')}>Revoke verification</Button>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button size="lg" disabled={decide.isPending} onClick={() => decide.mutate('approve')}>Approve verification</Button>
                      <Button size="lg" variant="outline" disabled={decide.isPending || tooShort} onClick={() => decide.mutate('request-info')}>Request information</Button>
                      <Button size="lg" variant="destructive" disabled={decide.isPending || tooShort} onClick={() => decide.mutate('reject')}>Reject evidence</Button>
                    </div>
                  )}
                </div>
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

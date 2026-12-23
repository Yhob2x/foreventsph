import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { AdminPage, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { EmptyState, LoadingRows, Notice, Pagination } from '@/components/admin/list-states'
import { MIN_REASON, ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { formatDateTime, humanize } from '@/lib/admin/format'
import {
  adminVerificationKey, decideVerification, deleteVerificationEvidence, downloadVerificationEvidence, getVerification, listVerifications,
} from '@/lib/admin/review-api'
import { cn } from '@/lib/utils'

type Decision = 'approve' | 'request-info' | 'reject' | 'revoke'
const DONE: Record<Decision, string> = {
  approve: 'Verification approved.', 'request-info': 'Information requested.', reject: 'Evidence rejected.', revoke: 'Verification revoked.',
}

export function AdminVerificationQueuePage() {
  usePageTitle('Verification review')
  const client = useQueryClient()
  const [status, setStatus] = useState('pending')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [done, setDone] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const list = useQuery({ queryKey: [...adminVerificationKey, 'list', status, page], queryFn: () => listVerifications(status, page) })
  const detail = useQuery({ queryKey: [...adminVerificationKey, 'detail', selected], queryFn: () => getVerification(selected!), enabled: !!selected })
  const decide = useMutation({
    mutationFn: (action: Decision) => decideVerification(selected!, action, reason.trim() || undefined),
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
  const select = (id: string | null) => {
    setSelected(id)
    setReason('')
    setDone('')
    decide.reset()
    download.reset()
  }

  // Below `lg` the detail replaces the list, so focus follows it.
  const heading = useRef<HTMLHeadingElement>(null)
  const loadedId = detail.data?.id
  useEffect(() => { if (loadedId) heading.current?.focus() }, [loadedId])

  const record = detail.data
  const tooShort = reason.trim().length < MIN_REASON

  return (
    <AdminPage title="Verification review" intro="Review business-activity evidence and make an audited decision. Government IDs are not required.">
      {/* Above both panes, so the list and the details start level. */}
      <div className={cn(selected && 'max-lg:hidden')}>
        <FilterField label="Queue status">
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); select(null) }} className={controlClass}>
            <option value="pending">Pending</option>
            <option value="needs_info">Needs information</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="revoked">Revoked</option>
          </select>
        </FilterField>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]">
        <section aria-label="Submissions" className={cn('grid gap-3', selected && 'max-lg:hidden')}>
          {list.isPending && <LoadingRows label="Loading submissions…" />}
          {list.isError && <FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} />}
          {list.data?.data.length === 0 && <EmptyState>No submissions with this status.</EmptyState>}
          {list.data && list.data.data.length > 0 && (
            <ul className="grid gap-2">
              {list.data.data.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-pressed={selected === item.id} onClick={() => select(item.id)}
                    className={cn('grid w-full gap-1 rounded-lg border p-4 text-left text-sm transition-colors', selected === item.id ? 'border-primary bg-accent' : 'border-border hover:bg-accent/50')}>
                    <span className="text-base font-medium">{item.supplier.name}</span>
                    <span className="text-muted-foreground">{item.evidence_count} {item.evidence_count === 1 ? 'evidence item' : 'evidence items'}</span>
                    <span className="text-muted-foreground">{item.submitted_at ? `Sent ${formatDateTime(item.submitted_at)}` : 'Date unavailable'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {list.data && <Pagination meta={list.data.meta} page={page} noun={['submission', 'submissions']} onPage={(next) => { setPage(next); select(null) }} />}
        </section>

        <section aria-label="Submission details" className={cn('grid min-w-0 gap-4', !selected && 'max-lg:hidden')}>
          {selected && <Button variant="outline" className="h-11 w-fit lg:hidden" onClick={() => select(null)}>Back to submissions</Button>}
          <Notice>{done}</Notice>
          {!selected && !!list.data?.data.length && <EmptyState>Select a submission to inspect its evidence and review it.</EmptyState>}
          {selected && detail.isPending && <LoadingRows label="Loading evidence…" rows={3} />}
          {detail.isError && <FormAlert error={toApiError(detail.error)} onRetry={() => void detail.refetch()} />}
          {record && (
            <div className="grid gap-6 rounded-lg border border-border p-4 sm:p-6">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">{record.supplier.name}</h2>
                  <StatusPill status={record.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{record.supplier.slug}{record.supplier.status && ` · Profile: ${humanize(record.supplier.status).toLowerCase()}`} · Sent {formatDateTime(record.submitted_at)}</p>
                {record.supplier_note && <p className="mt-3 max-w-prose text-sm break-words whitespace-pre-line">{record.supplier_note}</p>}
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
                          {item.download_url && <Button variant="outline" size="sm" className={rowButtonClass} disabled={download.isPending} aria-label={`Download ${item.file_name ?? 'file'}`} onClick={() => download.mutate(item.download_url!)}>Download</Button>}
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
              {['pending', 'needs_info', 'verified'].includes(record.status) && (
                <div className="grid gap-3 border-t border-border pt-5">
                  <div className="grid gap-1.5 text-sm">
                    <label htmlFor="verification-reason" className="font-medium">{record.status === 'verified' ? 'Revocation reason' : 'Decision reason / feedback'}</label>
                    <textarea id="verification-reason" aria-describedby="verification-reason-hint" rows={3} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} className={textareaClass} />
                    <p id="verification-reason-hint" className="text-muted-foreground">
                      {record.status === 'verified' ? 'Required to revoke' : 'Optional to approve. Required to request information or reject'}: at least {MIN_REASON} characters.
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

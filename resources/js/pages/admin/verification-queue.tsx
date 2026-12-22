import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import {
  adminVerificationKey, decideVerification, deleteVerificationEvidence, downloadVerificationEvidence, getVerification, listVerifications,
} from '@/lib/admin/review-api'

export function AdminVerificationQueuePage() {
  usePageTitle('Verification review')
  const client = useQueryClient()
  const [status, setStatus] = useState('pending')
  const [selected, setSelected] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const list = useQuery({ queryKey: [...adminVerificationKey, status], queryFn: () => listVerifications(status) })
  const detail = useQuery({ queryKey: [...adminVerificationKey, selected], queryFn: () => getVerification(selected!), enabled: !!selected })
  const decide = useMutation({
    mutationFn: (action: 'approve' | 'request-info' | 'reject' | 'revoke') => decideVerification(selected!, action, reason.trim() || undefined),
    onSuccess: () => {
      setReason('')
      void client.invalidateQueries({ queryKey: adminVerificationKey })
    },
  })
  const removeEvidence = useMutation({
    mutationFn: ({ evidenceId, reason }: { evidenceId: string; reason: string }) => deleteVerificationEvidence(selected!, evidenceId, reason),
    onSuccess: () => void client.invalidateQueries({ queryKey: [...adminVerificationKey, selected] }),
  })

  return (
    <div className="grid gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Verification review</h1>
        <p className="mt-1 text-sm text-muted-foreground">Review business-activity evidence and make an audited decision. Government IDs are not required.</p>
      </header>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="grid content-start gap-3">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Queue status</span>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setSelected(null) }} className="h-11 rounded-md border border-input bg-background px-3">
              <option value="pending">Pending</option>
              <option value="needs_info">Needs information</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
              <option value="revoked">Revoked</option>
            </select>
          </label>
          {list.isPending && <p className="text-sm text-muted-foreground">Loading submissions…</p>}
          {list.isError && <FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} />}
          {list.data?.data.length === 0 && <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No submissions in this queue.</p>}
          {list.data?.data.map((item) => (
            <button key={item.id} type="button" onClick={() => { setSelected(item.id); setReason('') }} className={'grid gap-1 rounded-lg border p-4 text-left transition-colors ' + (selected === item.id ? 'border-primary bg-muted/50' : 'border-border hover:bg-muted/30')}>
              <span className="font-medium">{item.supplier.name}</span>
              <span className="text-xs text-muted-foreground">{item.supplier.slug} · {item.evidence_count} evidence item(s)</span>
              <span className="text-xs capitalize text-muted-foreground">{item.status.replaceAll('_', ' ')} · {item.submitted_at ? new Date(item.submitted_at).toLocaleString() : 'Date unavailable'}</span>
            </button>
          ))}
        </section>
        <section className="min-w-0 rounded-lg border border-border p-4 sm:p-5">
          {!selected && <p className="text-sm text-muted-foreground">Select a submission to inspect its evidence and review it.</p>}
          {detail.isPending && selected && <p className="text-sm text-muted-foreground">Loading evidence…</p>}
          {detail.isError && <FormAlert error={toApiError(detail.error)} />}
          {detail.data && (
            <div className="grid gap-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Business</p>
                <h2 className="mt-1 text-xl font-semibold">{detail.data.supplier.name}</h2>
                <p className="text-sm text-muted-foreground">{detail.data.supplier.slug} · {detail.data.supplier.status}</p>
                {detail.data.supplier_note && <p className="mt-3 whitespace-pre-line text-sm">{detail.data.supplier_note}</p>}
              </div>
              <div className="grid gap-3">
                <h3 className="font-medium">Submitted evidence</h3>
                {detail.data.evidence.map((item) => (
                  <article key={item.id} className="grid gap-2 rounded-lg border border-border p-3">
                    <p className="text-sm font-medium capitalize">{item.type.replaceAll('_', ' ')}</p>
                    {item.note && <p className="text-sm text-muted-foreground">{item.note}</p>}
                    {item.url && <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-sm text-primary underline">{item.url}</a>}
                    {item.download_url && <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => downloadVerificationEvidence(item.download_url!)}>Download {item.file_name ?? 'file'} ({item.mime_type ?? 'file'})</Button>}
                    <Button type="button" size="sm" variant="destructive" className="w-fit" disabled={removeEvidence.isPending} onClick={() => { const note = window.prompt('Reason for removing this evidence (minimum 5 characters):'); if (note && note.trim().length >= 5) removeEvidence.mutate({ evidenceId: item.id, reason: note.trim() }) }}>Remove evidence</Button>
                  </article>
                ))}
                {detail.data.evidence.length === 0 && <p className="text-sm text-muted-foreground">No evidence items were attached.</p>}
                {removeEvidence.isError && <FormAlert error={toApiError(removeEvidence.error)} />}
              </div>
              {detail.data.decision_reason && <p className="text-sm text-muted-foreground">Previous decision: {detail.data.decision_reason}</p>}
              {['pending', 'needs_info'].includes(detail.data.status) && (
                <div className="grid gap-3 border-t border-border pt-4">
                  <label className="grid gap-1.5 text-sm">
                    <span className="font-medium">Decision reason / feedback</span>
                    <textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2" placeholder="Required for request information or rejection." />
                  </label>
                  {decide.isError && <FormAlert error={toApiError(decide.error)} />}
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={decide.isPending} onClick={() => decide.mutate('approve')}>Approve verification</Button>
                    <Button variant="outline" disabled={decide.isPending || reason.trim().length < 5} onClick={() => decide.mutate('request-info')}>Request information</Button>
                    <Button variant="destructive" disabled={decide.isPending || reason.trim().length < 5} onClick={() => decide.mutate('reject')}>Reject evidence</Button>
                  </div>
                </div>
              )}
              {detail.data.status === 'verified' && (
                <div className="grid gap-3 border-t border-border pt-4">
                  <label className="grid gap-1.5 text-sm"><span className="font-medium">Revocation reason</span><Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason required to revoke verification" /></label>
                  {decide.isError && <FormAlert error={toApiError(decide.error)} />}
                  <Button variant="destructive" className="w-fit" disabled={decide.isPending || reason.trim().length < 5} onClick={() => decide.mutate('revoke')}>Revoke verification</Button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default AdminVerificationQueuePage

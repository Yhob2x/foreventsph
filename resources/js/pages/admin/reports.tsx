import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminReportsKey, decideReport, listReports, type AdminReport, type ReportDecision, type ReportStatus } from '@/lib/admin/reports-api'
import { REPORT_REASONS } from '@/lib/public/reports'

const STATUSES: { value: ReportStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In review' },
  { value: 'actioned', label: 'Actioned' },
  { value: 'dismissed', label: 'Dismissed' },
]
const DECISION: Record<ReportDecision, { title: string; text: string; confirm: string }> = {
  dismiss: { title: 'Dismiss report', text: 'Nothing changes for the supplier. Other open reports on the same target are dismissed too.', confirm: 'Dismiss' },
  remove_item: { title: 'Remove photo', text: 'The item disappears from the public feed and profile. The supplier sees it marked “Removed by foreventsPh”.', confirm: 'Remove photo' },
  suspend_supplier: { title: 'Suspend supplier', text: 'The whole profile goes offline. The supplier sees this note as the suspension reason.', confirm: 'Suspend supplier' },
}
const reasonLabel = (value: string) => REPORT_REASONS.find((item) => item.value === value)?.label ?? value

/** Content reports (WP-2.11): visitors' reports on photos and profiles, newest first. */
export function AdminReportsPage() {
  usePageTitle('Reports')
  const client = useQueryClient()
  const [status, setStatus] = useState<ReportStatus>('open')
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: [...adminReportsKey, status, page], queryFn: () => listReports(status, page) })
  const [pending, setPending] = useState<{ report: AdminReport; decision: ReportDecision } | null>(null)
  const [note, setNote] = useState('')
  const [done, setDone] = useState('')
  const decide = useMutation({
    mutationFn: ({ report, decision }: { report: AdminReport; decision: ReportDecision }) => decideReport(report.id, decision, note.trim()),
    onSuccess: (count) => {
      setPending(null)
      setDone(`Resolved ${count} ${count === 1 ? 'report' : 'reports'}.`)
      void client.invalidateQueries({ queryKey: adminReportsKey })
    },
  })
  const open = (report: AdminReport, decision: ReportDecision) => {
    setNote('')
    decide.reset()
    setPending({ report, decision })
  }
  const confirm = (event: FormEvent) => {
    event.preventDefault()
    if (pending && note.trim().length >= 5) decide.mutate(pending)
  }

  return (
    <div className="grid gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="mt-1 text-sm text-muted-foreground">Photos and profiles visitors reported. Reporter emails are for admins only; never share them with the supplier.</p>
      </header>
      <label className="grid max-w-xs gap-1.5 text-sm">
        <span className="font-medium">Status</span>
        <select value={status} onChange={(event) => { setStatus(event.target.value as ReportStatus); setPage(1); setDone('') }} className="h-11 rounded-md border border-input bg-background px-3">
          {STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <p role="status" className={done ? 'rounded-md border border-border bg-muted px-4 py-3 text-sm' : 'sr-only'}>{done}</p>
      {query.isPending && <p className="text-sm text-muted-foreground">Loading reports…</p>}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.data.length === 0 && <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No reports with this status.</p>}
      {query.data && query.data.data.length > 0 && (
        <ul className="grid gap-4 lg:grid-cols-2">
          {query.data.data.map((report) => {
            const { supplier, item } = report.target
            const unresolved = report.status === 'open' || report.status === 'in_review'
            return (
              <li key={report.id} className="flex gap-4 rounded-lg border border-border p-4">
                {item && (
                  <div className="size-24 shrink-0 overflow-hidden rounded bg-muted">
                    {item.thumb_url
                      ? <img src={item.thumb_url} alt={item.caption ?? 'Reported item'} loading="lazy" decoding="async" className="size-full object-cover" />
                      : <span className="flex size-full items-center justify-center text-xs text-muted-foreground">{item.type === 'video_link' ? 'Video' : 'No preview'}</span>}
                  </div>
                )}
                <div className="grid min-w-0 flex-1 gap-1 text-sm">
                  <p className="font-medium">
                    {item ? (item.type === 'video_link' ? 'Video' : 'Photo') : 'Profile'}
                    {' · '}
                    {supplier ? <a href={`/suppliers/${supplier.slug}`} target="_blank" rel="noreferrer" className="text-primary underline">{supplier.name}</a> : 'Deleted supplier'}
                    {supplier && supplier.status !== 'published' && <span className="text-muted-foreground"> ({supplier.status.replaceAll('_', ' ')})</span>}
                  </p>
                  {item?.caption && <p className="truncate text-muted-foreground">{item.caption}</p>}
                  {item && item.moderation_status !== 'approved' && <p className="text-muted-foreground capitalize">Item {item.moderation_status}</p>}
                  <p><span className="text-muted-foreground">Reason: </span>{reasonLabel(report.reason)}</p>
                  {report.details && <p className="whitespace-pre-line break-words">{report.details}</p>}
                  <p className="text-muted-foreground">
                    {report.reporter_email ?? 'No reporter email'} · {report.created_at ? new Date(report.created_at).toLocaleString() : ''}
                  </p>
                  {unresolved && report.open_reports_on_target > 1 && <p className="font-medium">{report.open_reports_on_target} open reports on this {item ? 'item' : 'profile'}</p>}
                  {report.resolution_note && <p className="text-muted-foreground">Decision: {report.resolution_note}</p>}
                  {unresolved && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => open(report, 'dismiss')}>Dismiss</Button>
                      {item && item.moderation_status !== 'removed' && <Button size="sm" variant="destructive" onClick={() => open(report, 'remove_item')}>Remove photo</Button>}
                      {supplier && <Button size="sm" variant="destructive" onClick={() => open(report, 'suspend_supplier')}>Suspend supplier</Button>}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {query.data && query.data.meta.last_page > 1 && (
        <div className="flex items-center gap-3 text-sm">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {query.data.meta.current_page} of {query.data.meta.last_page}</span>
          <Button variant="outline" disabled={page >= query.data.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      <Dialog open={!!pending} onOpenChange={(value) => { if (!value) setPending(null) }}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={confirm} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{pending ? DECISION[pending.decision].title : ''}</DialogTitle>
              <DialogDescription>{pending ? DECISION[pending.decision].text : ''} Use at least 5 characters.</DialogDescription>
            </DialogHeader>
            <label className="grid gap-1.5 text-sm font-medium">
              Note
              <textarea value={note} onChange={(event) => setNote(event.target.value)} required minLength={5} maxLength={2000} rows={4} className="rounded-md border border-input bg-background px-3 py-2 font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30" />
            </label>
            {decide.isError && <FormAlert error={toApiError(decide.error)} />}
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={() => setPending(null)}>Cancel</Button>
              <Button type="submit" size="lg" variant={pending?.decision === 'dismiss' ? 'default' : 'destructive'} disabled={decide.isPending || note.trim().length < 5}>
                {decide.isPending ? 'Saving…' : pending ? DECISION[pending.decision].confirm : 'Confirm'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default AdminReportsPage

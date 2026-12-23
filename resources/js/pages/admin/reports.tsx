import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass } from '@/components/admin/control-class'
import { EmptyState, LoadingRows, Notice, Pagination } from '@/components/admin/list-states'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { formatDateTime } from '@/lib/admin/format'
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

function ReportCard({ report, onDecide }: { report: AdminReport; onDecide: (decision: ReportDecision) => void }) {
  const { supplier, item } = report.target
  const unresolved = report.status === 'open' || report.status === 'in_review'
  return (
    <li className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row sm:p-5">
      {item && (
        <div className="size-24 shrink-0 overflow-hidden rounded bg-muted sm:size-28">
          {item.thumb_url
            ? <img src={item.thumb_url} alt={item.caption ?? 'Reported item'} loading="lazy" decoding="async" className="size-full object-cover" />
            : <span className="flex size-full items-center justify-center text-xs text-muted-foreground">{item.type === 'video_link' ? 'Video' : 'No preview'}</span>}
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
        <p className="text-base font-semibold">{reasonLabel(report.reason)}</p>
        <p>
          {item ? (item.type === 'video_link' ? 'Video' : 'Photo') : 'Profile'}
          {' · '}
          {supplier ? <a href={`/suppliers/${supplier.slug}`} target="_blank" rel="noreferrer" className="font-medium text-brand-strong underline">{supplier.name}</a> : 'Deleted supplier'}
        </p>
        <div className="flex flex-wrap gap-2 empty:hidden">
          {supplier && supplier.status !== 'published' && <StatusPill status={supplier.status} label={`Supplier ${supplier.status.replaceAll('_', ' ')}`} />}
          {item && item.moderation_status !== 'approved' && <StatusPill status={item.moderation_status} label={`Item ${item.moderation_status.replaceAll('_', ' ')}`} />}
        </div>
        {item?.caption && <p className="truncate text-muted-foreground">{item.caption}</p>}
        {report.details && <p className="break-words whitespace-pre-line">{report.details}</p>}
        <p className="break-words text-muted-foreground">{report.reporter_email ?? 'No reporter email'} · {formatDateTime(report.created_at)}</p>
        {unresolved && report.open_reports_on_target > 1 && <p className="font-medium text-warning">{report.open_reports_on_target} open reports on this {item ? 'item' : 'profile'}</p>}
        {report.resolution_note && <p className="break-words"><span className="font-medium">Decision:</span> {report.resolution_note}</p>}
        {unresolved && (
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <Button size="sm" variant="outline" className="h-11 md:h-9" onClick={() => onDecide('dismiss')}>Dismiss</Button>
            {item && item.moderation_status !== 'removed' && <Button size="sm" variant="destructive" className="h-11 md:h-9" onClick={() => onDecide('remove_item')}>Remove photo</Button>}
            {supplier && <Button size="sm" variant="destructive" className="h-11 md:h-9" onClick={() => onDecide('suspend_supplier')}>Suspend supplier</Button>}
          </div>
        )}
      </div>
    </li>
  )
}

/** Content reports (WP-2.11): visitors' reports on photos and profiles, newest first. */
export function AdminReportsPage() {
  usePageTitle('Reports')
  const client = useQueryClient()
  const [status, setStatus] = useState<ReportStatus>('open')
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: [...adminReportsKey, status, page], queryFn: () => listReports(status, page) })
  const [pending, setPending] = useState<{ report: AdminReport; decision: ReportDecision } | null>(null)
  const [done, setDone] = useState('')
  const decide = useMutation({
    mutationFn: ({ report, decision, note }: { report: AdminReport; decision: ReportDecision; note: string }) => decideReport(report.id, decision, note),
    onSuccess: (count) => {
      setPending(null)
      setDone(`Resolved ${count} ${count === 1 ? 'report' : 'reports'}.`)
      void client.invalidateQueries({ queryKey: adminReportsKey })
    },
  })
  const affected = pending?.report.target.supplier?.name

  return (
    <AdminPage title="Reports" intro="Photos and profiles visitors reported. Reporter emails are for admins only; never share them with the supplier.">
      <FilterBar>
        <FilterField label="Status">
          <select value={status} onChange={(event) => { setStatus(event.target.value as ReportStatus); setPage(1); setDone('') }} className={controlClass}>
            {STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      <Notice>{done}</Notice>
      {query.isPending && <LoadingRows label="Loading reports…" />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.data.length === 0 && <EmptyState>{status === 'open' ? 'No open reports.' : 'No reports with this status.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <ul className="grid gap-4 xl:grid-cols-2">
          {query.data.data.map((report) => (
            <ReportCard key={report.id} report={report} onDecide={(decision) => { decide.reset(); setPending({ report, decision }) }} />
          ))}
        </ul>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['report', 'reports']} onPage={setPage} />}
      <ReasonDialog
        open={pending !== null}
        title={pending ? DECISION[pending.decision].title : ''}
        description={pending && <>{affected && <span className="mb-1 block font-medium text-foreground">{affected}</span>}{DECISION[pending.decision].text}</>}
        label="Note"
        confirmLabel={pending ? DECISION[pending.decision].confirm : ''}
        destructive={!!pending && pending.decision !== 'dismiss'}
        pending={decide.isPending}
        error={decide.isError ? toApiError(decide.error) : null}
        onConfirm={(note) => pending && decide.mutate({ ...pending, note })}
        onClose={() => setPending(null)}
      />
    </AdminPage>
  )
}

export default AdminReportsPage

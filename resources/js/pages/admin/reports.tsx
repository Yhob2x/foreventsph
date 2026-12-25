import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from '@inertiajs/react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { EmptyState, Notice, Pagination } from '@/components/admin/list-states'
import { SkeletonCards, Updating } from '@/components/skeletons'
import { QueueSearch } from '@/components/admin/queue-search'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { useSearchParams } from '@/hooks/use-search-params'
import { isFirstLoad } from '@/lib/keep-previous'
import { toApiError } from '@/lib/api'
import { adminEventPlansKey, adminEventPlanUrl } from '@/lib/admin/event-plans-api'
import { formatDateTime } from '@/lib/admin/format'
import { adminReportsKey, decideReport, listReports, readReportedMessage, type AdminReport, type ReportDecision, type ReportStatus } from '@/lib/admin/reports-api'
import { publicationReviewUrl } from '@/lib/admin/review-api'
import { REPORT_REASONS } from '@/lib/public/reports'

const STATUSES: { value: ReportStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'actioned', label: 'Actioned' },
  { value: 'dismissed', label: 'Dismissed' },
]
const DECISION: Record<ReportDecision, { title: string; text: string; confirm: string }> = {
  dismiss: { title: 'Dismiss report', text: 'Nothing changes for the person reported. Other open reports on the same target are dismissed too.', confirm: 'Dismiss' },
  remove_item: { title: 'Remove photo', text: 'The item disappears from the public feed and profile. The supplier reads the reason you give them and can ask for a review.', confirm: 'Remove photo' },
  remove_message: { title: 'Remove message', text: 'Both sides see “Message removed by foreventsPh” instead of the text. The sender is told why it was removed, not who reported it.', confirm: 'Remove message' },
  hide_plan: { title: 'Hide plan', text: 'Nobody can open or copy the shared plan. The creator keeps their own plan and is told why, not who reported it.', confirm: 'Hide plan' },
  suspend_supplier: { title: 'Suspend supplier', text: 'The whole profile goes offline. The supplier reads the reason you give them and can ask for a review.', confirm: 'Suspend supplier' },
}
const reasonLabel = (value: string) => REPORT_REASONS.find((item) => item.value === value)?.label ?? value

/** The text loads only on request, because each read of a private message is recorded. */
function ReportedMessage({ report }: { report: AdminReport }) {
  const read = useMutation({ mutationFn: () => readReportedMessage(report.id) })
  if (read.isSuccess) return <blockquote className="rounded bg-muted px-3 py-2 break-words whitespace-pre-line">{read.data}</blockquote>
  return (
    <div className="grid justify-items-start gap-2">
      <Button size="sm" variant="outline" className={rowButtonClass} disabled={read.isPending} onClick={() => read.mutate()}>{read.isPending ? 'Loading…' : 'Read message'}</Button>
      <p className="text-muted-foreground">Private message. Reading it is recorded in the audit log.</p>
      {read.isError && <FormAlert error={toApiError(read.error)} />}
    </div>
  )
}

function ReportCard({ report, onDecide }: { report: AdminReport; onDecide: (decision: ReportDecision) => void }) {
  const { supplier, item, message, event_plan: plan } = report.target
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
        {plan ? (
          <p className="break-words">Event plan · <Link href={adminEventPlanUrl(plan.id)} className="font-medium text-brand-strong underline">{plan.title}</Link> · Shared by {plan.creator_name}</p>
        ) : report.target.type === 'event_plan' ? <p>Event plan · Deleted</p> : <p>
          {item ? (item.type === 'video_link' ? 'Video' : 'Photo') : message ? (message.from === 'supplier' ? 'Message from the supplier' : 'Message from a customer to') : report.target.type === 'inquiry_message' ? 'Message that no longer exists' : 'Profile'}
          {' · '}
          {!supplier ? 'Deleted supplier' : supplier.deleted ? <span className="font-medium">{supplier.name}</span> : <>
            <a href={`/suppliers/${supplier.slug}`} target="_blank" rel="noreferrer" className="font-medium text-brand-strong underline">{supplier.name}</a>
            {' · '}
            <Link href={publicationReviewUrl(supplier.id)} className="text-brand-strong underline" aria-label={`Review business ${supplier.name}`}>Review business</Link>
          </>}
        </p>}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {supplier?.deleted && <StatusPill status="removed" label="Business deleted" />}
          {plan?.hidden && <StatusPill status="removed" label="Hidden" />}
          {supplier && !supplier.deleted && supplier.status !== 'published' && <StatusPill status={supplier.status} label={`Supplier ${supplier.status.replaceAll('_', ' ')}`} />}
          {item && item.moderation_status !== 'approved' && <StatusPill status={item.moderation_status} label={`Item ${item.moderation_status.replaceAll('_', ' ')}`} />}
          {message?.removed && <StatusPill status="removed" label="Message removed" />}
        </div>
        {item?.caption && <p className="truncate text-muted-foreground">{item.caption}</p>}
        {message && <ReportedMessage report={report} />}
        {report.details && <p className="break-words whitespace-pre-line">{report.details}</p>}
        <p className="break-words text-muted-foreground">{report.reporter_email ?? 'No reporter email'} · {formatDateTime(report.created_at)}</p>
        {unresolved && report.open_reports_on_target > 1 && <p className="font-medium text-warning">{report.open_reports_on_target} open reports on this {item ? 'item' : message ? 'message' : plan ? 'plan' : 'profile'}</p>}
        {report.resolution_note && <p className="break-words"><span className="font-medium">Decision:</span> {report.resolution_note}</p>}
        {unresolved && (
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => onDecide('dismiss')}>Dismiss</Button>
            {item && item.moderation_status !== 'removed' && <Button size="sm" variant="destructive" className={rowButtonClass} onClick={() => onDecide('remove_item')}>Remove photo</Button>}
            {message && !message.removed && <Button size="sm" variant="destructive" className={rowButtonClass} onClick={() => onDecide('remove_message')}>Remove message</Button>}
            {plan && !plan.hidden && <Button size="sm" variant="destructive" className={rowButtonClass} onClick={() => onDecide('hide_plan')}>Hide plan</Button>}
            {supplier && !supplier.deleted && supplier.status !== 'suspended' && message?.from !== 'customer' && <Button size="sm" variant="destructive" className={rowButtonClass} onClick={() => onDecide('suspend_supplier')}>Suspend supplier</Button>}
          </div>
        )}
      </div>
    </li>
  )
}

/** Content reports (WP-2.11): reports on photos, profiles, inquiry messages (WP-2.6) and event plans (WP-6.1). Open ones oldest first. */
export function AdminReportsPage() {
  usePageTitle('Reports')
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? 'open') as ReportStatus
  const q = params.get('q') ?? ''
  const page = Number(params.get('page')) || 1
  // Without a search the key is the one of useAdminQueues, so the data is shared.
  const filters: Parameters<typeof listReports> = q ? [status, page, q] : [status, page]
  const query = useQuery({ queryKey: [...adminReportsKey, ...filters], queryFn: () => listReports(...filters), placeholderData: keepPreviousData })
  const [pending, setPending] = useState<{ report: AdminReport; decision: ReportDecision } | null>(null)
  const [done, setDone] = useState('')
  const decide = useMutation({
    mutationFn: ({ report, decision, note, shown }: { report: AdminReport; decision: ReportDecision; note: string; shown: string }) => decideReport(report.id, decision, note, shown),
    onSuccess: (count) => {
      setPending(null)
      setDone(`Resolved ${count} ${count === 1 ? 'report' : 'reports'}.`)
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminReportsKey })
      void client.invalidateQueries({ queryKey: adminEventPlansKey })
    },
  })
  /** A page adds a history entry, so Back works; a filter replaces it and starts at page 1. */
  const go = (changes: Record<string, string>, options?: { replace: boolean }) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    setParams(next, options)
    setDone('')
  }
  const filter = (key: string, value: string) => go({ [key]: value, page: '' }, { replace: true })
  const target = pending?.report.target
  const affected = target?.event_plan ? target.event_plan.title : target?.supplier && (target.message?.from === 'customer' ? `Customer's message to ${target.supplier.name}` : target.supplier.name)

  return (
    <AdminPage title="Reports" intro="Photos, profiles, event plans and inquiry messages people reported. Reporter emails are for admins only; never share them with the supplier, the creator or the sender.">
      <FilterBar>
        <FilterField label="Search by business or plan name">
          <QueueSearch value={q} onSearch={(text) => filter('q', text)} />
        </FilterField>
        <FilterField label="Status">
          <select value={status} onChange={(event) => filter('status', event.target.value)} className={controlClass}>
            {STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      <Notice>{done}</Notice>
      {isFirstLoad(query) && <SkeletonCards label="Loading reports…" className="xl:grid-cols-2" lines={4} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>{q ? 'No reports with this status match that name.' : status === 'open' ? 'No open reports.' : 'No reports with this status.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <ul className="grid gap-4 xl:grid-cols-2">
            {query.data.data.map((report) => (
              <ReportCard key={report.id} report={report} onDecide={(decision) => { decide.reset(); setPending({ report, decision }) }} />
            ))}
          </ul>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['report', 'reports']} onPage={(next) => go({ page: String(next) })} />}
      <ReasonDialog
        open={pending !== null}
        title={pending ? DECISION[pending.decision].title : ''}
        description={pending && <>{affected && <span className="mb-1 block font-medium text-foreground">{affected}</span>}{DECISION[pending.decision].text}</>}
        label="Note for admins"
        shownLabel={!pending || pending.decision === 'dismiss' ? undefined : pending.decision === 'remove_message' ? 'Reason for the sender' : pending.decision === 'hide_plan' ? 'Reason for the creator' : 'Reason for the supplier'}
        confirmLabel={pending ? DECISION[pending.decision].confirm : ''}
        destructive={!!pending && pending.decision !== 'dismiss'}
        pending={decide.isPending}
        error={decide.isError ? toApiError(decide.error) : null}
        onConfirm={(note, shown) => pending && decide.mutate({ ...pending, note, shown })}
        onClose={() => setPending(null)}
      />
    </AdminPage>
  )
}

export default AdminReportsPage

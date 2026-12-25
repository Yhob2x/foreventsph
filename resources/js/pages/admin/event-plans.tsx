import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Notice, Pagination } from '@/components/admin/list-states'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { PlanContentView } from '@/components/event-plans/plan-content-view'
import { SkeletonPanel, SkeletonTable, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { AUDIT_ACTION_LABEL } from '@/lib/admin/audit-actions'
import {
  adminEventPlansKey, decideEventPlan, eventPlanStatuses, getAdminEventPlan, listAdminEventPlans,
  type AdminEventPlanDetail, type EventPlanDecision, type EventPlanStatus,
} from '@/lib/admin/event-plans-api'
import { formatDateTime, humanize } from '@/lib/admin/format'
import { adminReportsKey } from '@/lib/admin/reports-api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { isFirstLoad } from '@/lib/keep-previous'

const STATUS_LABEL: Record<EventPlanStatus, string> = {
  pending: 'Waiting for review', published: 'Published', unlisted: 'Unlisted', hidden: 'Hidden', reported: 'Reported', rejected: 'Rejected',
}
const EMPTY: Record<EventPlanStatus, string> = {
  pending: 'No plans are waiting for review.', published: 'No plans are published.', unlisted: 'No plans are shared by link only.',
  hidden: 'No plans are hidden.', reported: 'No plans have open reports.', rejected: 'No plans are rejected.',
}
const DECISION: Record<EventPlanDecision, { label: string; text: string; done: string; destructive?: boolean }> = {
  approve: { label: 'Approve plan', text: 'This version becomes public in Discover Event Plans, also when the plan was hidden. Your reason is kept in the audit log.', done: 'Plan approved.' },
  reject: { label: 'Reject plan', text: 'This version is not published. The creator reads this reason, so say what to change. Hide the plan if it should not be shared at all.', done: 'Plan rejected.', destructive: true },
  hide: { label: 'Hide plan', text: 'Nobody can open or copy the shared plan. The creator keeps their own plan and needs your approval to share it again. They read this reason, so do not name who reported it.', done: 'Plan hidden.', destructive: true },
  restore: { label: 'Restore plan', text: 'The shared plan can be opened again as it was before. The creator is told. Only admins see this reason.', done: 'Plan restored.' },
  'suspend-publishing': { label: 'Suspend publishing', text: 'The creator cannot share any plan until you allow it again, and their waiting plans leave the queue. Plans that are live stay until you hide them. The creator reads this reason.', done: 'Publishing suspended for this account.', destructive: true },
  'allow-publishing': { label: 'Allow publishing', text: 'The creator can share plans again. The creator is told. Only admins see this reason.', done: 'Publishing allowed for this account.' },
}
const STATE_LABEL: Record<AdminEventPlanDetail['state'], string> = { public: 'Public', unlisted: 'Unlisted', private: 'Not shared', hidden: 'Hidden' }
/** The colors of StatusPill by meaning; the label carries it. */
const STATE_TONE: Record<AdminEventPlanDetail['state'], string> = { public: 'published', unlisted: 'open', private: 'inactive', hidden: 'removed' }
const VERSION_LABEL: Record<string, string> = { unreviewed: 'Live without a review', pending: 'Waiting for review', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn' }
const COLUMNS = [
  { label: 'Plan' }, { label: 'Creator' }, { label: 'Status' }, { label: 'Views', align: 'right' as const }, { label: 'Copies', align: 'right' as const },
  { label: 'Open reports', align: 'right' as const }, { label: 'Actions', srOnly: true },
]

function Review({ data, busy, onDecide }: { data: AdminEventPlanDetail; busy: boolean; onDecide: (decision: EventPlanDecision) => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const waiting = data.version.status === 'pending'
  const { creator } = data

  return (
    <div className="grid grid-cols-1 gap-6 rounded-lg border border-border p-4 sm:p-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 ref={heading} tabIndex={-1} className="mr-1 min-w-0 text-xl font-semibold break-words outline-none">{data.content.title}</h2>
          <StatusPill status={STATE_TONE[data.state]} label={STATE_LABEL[data.state]} />
          {waiting && <StatusPill status="pending" label="Waiting for review" />}
          {creator.publishing_suspended && <StatusPill status="suspended" label="Publishing suspended" />}
        </div>
        <p className="mt-1 text-sm break-words text-muted-foreground">Shows as “{data.content.creator_name}” · Account {creator.account_name}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {data.views.toLocaleString('en-PH')} {data.views === 1 ? 'view' : 'views'} · {data.copies.toLocaleString('en-PH')} {data.copies === 1 ? 'copy' : 'copies'}
          {data.open_reports > 0 && <span className="font-medium text-warning"> · {data.open_reports} open {data.open_reports === 1 ? 'report' : 'reports'}</span>}
        </p>
        <p className="mt-3 text-sm font-medium">You are reading version {data.version.number}{data.version.is_live ? ', which people see now.' : waiting && data.has_live_version ? '. People still see an earlier version.' : '. It is not live.'}</p>
        {data.slug && <a href={`/event-plans/${encodeURIComponent(data.slug)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">Open the shared page (new tab)</a>}
      </div>

      <PlanContentView content={data.content} level={3} />

      <section aria-labelledby="versions" className="border-t border-border pt-5">
        <h3 id="versions" className="font-semibold">Versions</h3>
        <ul className="mt-2 divide-y divide-border text-sm">
          {data.versions.map((version) => (
            <li key={version.number} className="py-2 break-words">
              <span className="font-medium">Version {version.number}</span> · {humanize(version.visibility)} · {VERSION_LABEL[version.status]}{version.is_live && ' · Live'}
              <span className="block text-muted-foreground">Sent {formatDateTime(version.submitted_at)}{version.reviewed_at && ` · Decided ${formatDateTime(version.reviewed_at)} by ${version.reviewed_by ?? 'a former admin'}`}</span>
              {version.reason && <span className="block whitespace-pre-line">Reason: {version.reason}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="history" className="border-t border-border pt-5">
        <h3 id="history" className="font-semibold">History</h3>
        {data.history.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Nothing recorded yet.</p> : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {data.history.map((entry, i) => (
              <li key={i} className="py-2 break-words">
                <span className="font-medium">{AUDIT_ACTION_LABEL[entry.action] ?? entry.action}</span>
                {entry.changes?.status && <> · {humanize(entry.changes.status.before)} to {entry.changes.status.after}</>}
                <span className="block text-muted-foreground">{entry.by ?? 'Deleted account'} · {formatDateTime(entry.at)}</span>
                {entry.reason && <span className="block whitespace-pre-line">Reason: {entry.reason}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-2 border-t border-border pt-5">
        {waiting && <>
          <Button size="lg" disabled={busy} onClick={() => onDecide('approve')}>Approve plan</Button>
          <Button size="lg" variant="destructive" disabled={busy} onClick={() => onDecide('reject')}>Reject plan</Button>
        </>}
        {data.state === 'hidden'
          ? <Button size="lg" variant="outline" disabled={busy} onClick={() => onDecide('restore')}>Restore plan</Button>
          : <Button size="lg" variant="destructive" disabled={busy} onClick={() => onDecide('hide')}>Hide plan</Button>}
        {creator.publishing_suspended
          ? <Button size="lg" variant="outline" disabled={busy} onClick={() => onDecide('allow-publishing')}>Allow publishing</Button>
          : <Button size="lg" variant="outline" disabled={busy} onClick={() => onDecide('suspend-publishing')}>Suspend publishing</Button>}
      </div>
    </div>
  )
}

/** Published event plans (WP-6.1). Admins read shared versions only, never the private plan behind one. */
export function AdminEventPlansPage() {
  usePageTitle('Event plans')
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const status = eventPlanStatuses.find((value) => value === params.get('status')) ?? 'published'
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)
  const selected = params.get('open')
  const [done, setDone] = useState('')
  const [pending, setPending] = useState<{ id: string; title: string; version: number; decision: EventPlanDecision } | null>(null)
  // The key of the waiting list is the one of useAdminQueues, so the data is shared.
  const query = useQuery({ queryKey: [...adminEventPlansKey, 'list', status, page], queryFn: () => listAdminEventPlans(status, page), placeholderData: keepPreviousData })
  const detail = useQuery({ queryKey: [...adminEventPlansKey, 'detail', selected], queryFn: () => getAdminEventPlan(selected!), enabled: !!selected })
  const decide = useMutation({
    mutationFn: ({ id, decision, version, reason }: { id: string; decision: EventPlanDecision; version: number; reason: string }) =>
      decideEventPlan(id, decision, reason, decision === 'approve' || decision === 'reject' ? version : undefined),
    onSuccess: (_, { decision }) => {
      setPending(null)
      setDone(DECISION[decision].done)
    },
    // Also after a refusal: a newer version or another admin's decision must show before the next one.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminEventPlansKey })
      void client.invalidateQueries({ queryKey: adminReportsKey })
    },
  })
  /** Opening a plan or a page adds a history entry, so Back works; a filter replaces it and starts at page 1. */
  const go = (changes: Record<string, string>, options?: { replace: boolean }) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    setParams(next, options)
    setDone('')
  }
  const counts = query.data?.counts

  return (
    <AdminPage
      title="Event plans"
      intro="Plans go live without your approval. Check the newest here, and hide what should not be shared. A plan you hid waits for you before it can come back."
      actions={selected && <Button variant="outline" className="h-11" onClick={() => go({ open: '' })}>Back to list</Button>}
    >
      <Notice>{done}</Notice>
      {selected ? (
        <>
          {detail.isPending && <SkeletonPanel label="Loading the plan…" lines={10} />}
          {detail.isError && <FormAlert error={toApiError(detail.error)} onRetry={() => void detail.refetch()} />}
          {detail.data && <Review key={detail.data.id} data={detail.data} busy={decide.isPending} onDecide={(decision) => {
            decide.reset()
            setDone('')
            setPending({ id: detail.data.id, title: detail.data.content.title, version: detail.data.version.number, decision })
          }} />}
        </>
      ) : (
        <>
          <FilterBar>
            <FilterField label="Status">
              <select value={status} onChange={(event) => go({ status: event.target.value, page: '' }, { replace: true })} className={controlClass}>
                {eventPlanStatuses.map((value) => <option key={value} value={value}>{STATUS_LABEL[value]}{(value === 'pending' || value === 'reported') && counts ? ` (${counts[value]})` : ''}</option>)}
              </select>
            </FilterField>
          </FilterBar>
          {status !== 'pending' && !!counts?.pending && <p className="flex flex-wrap items-center gap-x-4 text-sm font-medium">{counts.pending === 1 ? '1 plan waits' : `${counts.pending} plans wait`} for your review.<Button variant="outline" className="h-11" onClick={() => go({ status: 'pending', page: '' })}>Show waiting</Button></p>}
          {isFirstLoad(query) && !query.isError && <SkeletonTable label="Loading event plans…" columns={COLUMNS} />}
          {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
          {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>{EMPTY[status]}</EmptyState>}
          {query.data && query.data.data.length > 0 && (
            <Updating busy={query.isPlaceholderData}>
              <DataTable caption="Event plans" columns={COLUMNS}>
                {query.data.data.map((plan) => (
                  <Row key={plan.id}>
                    <RowHeader><span className="break-words">{plan.title}</span><span className="block text-xs font-normal text-muted-foreground">{[plan.event_type.name, plan.location?.name].filter(Boolean).join(' · ')}</span></RowHeader>
                    <Cell label="Creator"><span className="min-w-0 break-words max-md:text-right">{plan.creator_name}<span className="block text-xs text-muted-foreground">{plan.creator.account_name}{plan.creator.publishing_suspended && ' · Publishing suspended'}</span></span></Cell>
                    <Cell label="Status"><span className="flex flex-wrap gap-1 max-md:justify-end"><StatusPill status={STATE_TONE[plan.state]} label={STATE_LABEL[plan.state]} />{status === 'pending' && <StatusPill status="pending" label="Waiting for review" />}</span></Cell>
                    <Cell label="Views" align="right">{plan.views.toLocaleString('en-PH')}</Cell>
                    <Cell label="Copies" align="right">{plan.copies.toLocaleString('en-PH')}</Cell>
                    <Cell label="Open reports" align="right">{plan.open_reports}</Cell>
                    <ActionsCell><Button size="sm" variant="outline" className={rowButtonClass} aria-label={`Open ${plan.title}`} onClick={() => go({ open: plan.id })}>Open</Button></ActionsCell>
                  </Row>
                ))}
              </DataTable>
            </Updating>
          )}
          {query.data && <Pagination meta={query.data.meta} page={page} noun={['plan', 'plans']} onPage={(next) => go({ page: String(next) })} />}
        </>
      )}
      <ReasonDialog
        open={pending !== null}
        title={pending ? DECISION[pending.decision].label : ''}
        description={pending && <><span className="mb-1 block font-medium break-words text-foreground">{pending.title}{(pending.decision === 'approve' || pending.decision === 'reject') && `, version ${pending.version}`}</span>{DECISION[pending.decision].text}</>}
        label="Reason"
        maxLength={500}
        confirmLabel={pending ? DECISION[pending.decision].label : ''}
        destructive={!!pending && DECISION[pending.decision].destructive}
        pending={decide.isPending}
        error={decide.isError ? withFieldMessage(decide.error) : null}
        onConfirm={(reason) => pending && decide.mutate({ ...pending, reason })}
        onClose={() => setPending(null)}
      />
    </AdminPage>
  )
}

export default AdminEventPlansPage

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { SkeletonTable, Updating } from '@/components/skeletons'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { isFirstLoad } from '@/lib/keep-previous'
import { AUDIT_ACTION_LABEL } from '@/lib/admin/audit-actions'
import { formatDateTime, humanize } from '@/lib/admin/format'
import { adminAuditLogsKey, listAuditLogs, type AuditLogFilters } from '@/lib/admin/review-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { withFieldMessage } from '@/lib/auth/form-errors'

const COLUMNS = [{ label: 'Action' }, { label: 'About' }, { label: 'Date' }, { label: 'Actor' }, { label: 'Reason' }, { label: 'Changes' }]
const FILTERS = ['action', 'actor', 'from', 'to'] as const
const text = (value: unknown): string => value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0) ? 'empty' : typeof value === 'boolean' ? (value ? 'yes' : 'no') : Array.isArray(value) ? value.map(text).join(', ') : typeof value === 'object' ? Object.entries(value).map(([key, part]) => `${humanize(key)} ${text(part)}`).join(', ') : String(value).replaceAll('_', ' ')
/** `{field: {before, after}}` reads as "Field: old → new"; anything else as "Field: value". */
const changeLines = (changes: unknown) => Object.entries(changes && typeof changes === 'object' ? changes : {}).map(([field, value]: [string, unknown]) => {
  const pair = value && typeof value === 'object' && 'before' in value && 'after' in value ? value : null
  return { field: humanize(field), value: pair ? `${text(pair.before)} → ${text(pair.after)}` : text(value) }
})

function Changes({ lines }: { lines: { field: string; value: string }[] }) {
  if (lines.length === 0) return '—'
  const list = <ul className="grid min-w-0 gap-0.5 text-sm break-words">{lines.map(({ field, value }) => <li key={field}><span className="text-muted-foreground">{field}:</span> {value}</li>)}</ul>
  // Two lines fit in the row; more open on request.
  return lines.length <= 2 ? list : (
    <details className="min-w-0">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-strong md:min-h-8">View {lines.length} changes</summary>
      {list}
    </details>
  )
}

export function AdminAuditLogsPage() {
  usePageTitle('Audit logs')
  const { params, page, change, filter } = useListParams()
  const filters: AuditLogFilters = Object.fromEntries(FILTERS.flatMap((key) => (params.get(key) ? [[key, params.get(key)]] : [])))
  const filtered = Object.keys(filters).length > 0
  const query = useQuery({ queryKey: [...adminAuditLogsKey, filters, page], queryFn: () => listAuditLogs(filters, page), placeholderData: keepPreviousData })
  // A new key empties the fields, which keep their own text while typing.
  const [formKey, setFormKey] = useState(0)
  const search = (form: HTMLFormElement) => {
    const data = new FormData(form)
    filter(Object.fromEntries(FILTERS.map((key) => [key, String(data.get(key) ?? '').trim()])))
  }
  const clear = () => {
    filter(Object.fromEntries(FILTERS.map((key) => [key, ''])))
    setFormKey(formKey + 1)
  }

  return (
    <AdminPage title="Audit logs" intro="Append-only history of administrative and system actions. Times are in Manila time.">
      <form key={formKey} role="search" className="grid gap-1.5" onSubmit={(event) => { event.preventDefault(); search(event.currentTarget) }}>
        <FilterBar className="grid-cols-2">
          <FilterField label="Action code"><Input name="action" type="search" list="audit-actions" className="h-11" maxLength={100} aria-describedby="audit-action-hint" defaultValue={filters.action} /></FilterField>
          <FilterField label="Actor name or email"><Input name="actor" type="search" className="h-11" maxLength={100} defaultValue={filters.actor} /></FilterField>
          <FilterField label="From"><Input name="from" type="date" className="h-11" defaultValue={filters.from} /></FilterField>
          <FilterField label="To"><Input name="to" type="date" className="h-11" defaultValue={filters.to} /></FilterField>
          <Button type="submit" variant="outline" className="col-span-2 h-11">Search</Button>
        </FilterBar>
        <datalist id="audit-actions">{Object.entries(AUDIT_ACTION_LABEL).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</datalist>
        <p id="audit-action-hint" className="text-sm text-muted-foreground">The action code is the small text under each action, or a part of it, for example supplier.verification. Suggestions show while you type.</p>
      </form>
      {isFirstLoad(query) && <SkeletonTable label="Loading audit events…" columns={COLUMNS} />}
      {query.isError && <FormAlert error={withFieldMessage(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && (
        filtered
          ? <EmptyState action={<Button variant="outline" className="h-11" onClick={clear}>Clear filters</Button>}>No audit events match these filters.</EmptyState>
          : <EmptyState>No audit events yet.</EmptyState>
      )}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Audit events" columns={COLUMNS}>
            {query.data.data.map((log) => (
              <Row key={log.row_ref}>
                <RowHeader>
                  {AUDIT_ACTION_LABEL[log.action]}
                  <span className={AUDIT_ACTION_LABEL[log.action] ? 'block text-xs font-normal break-all text-muted-foreground' : 'break-all'}>{log.action}</span>
                </RowHeader>
                <Cell label="About" className="max-w-xs"><span className="break-words max-md:text-right">{log.subject ?? '—'}</span></Cell>
                <Cell label="Date" className="text-muted-foreground md:whitespace-nowrap">{formatDateTime(log.created_at)}</Cell>
                <Cell label="Actor"><span className="max-md:text-right">{log.actor ?? 'System'}{log.actor_role && <span className="block text-xs text-muted-foreground">{humanize(log.actor_role)}</span>}</span></Cell>
                <Cell label="Reason" className="max-w-xs"><span className="break-words whitespace-pre-wrap">{log.reason ?? '—'}</span></Cell>
                <Cell label="Changes" className="max-w-sm">
                  <Changes lines={changeLines(log.changes)} />
                </Cell>
              </Row>
            ))}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['event', 'events']} onPage={(next) => change({ page: String(next) })} />}
    </AdminPage>
  )
}

export default AdminAuditLogsPage

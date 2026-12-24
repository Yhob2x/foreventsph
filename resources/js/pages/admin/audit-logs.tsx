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
import { useSearchParams } from '@/hooks/use-search-params'
import { isFirstLoad } from '@/lib/keep-previous'
import { AUDIT_ACTION_LABEL } from '@/lib/admin/audit-actions'
import { formatDateTime, humanize } from '@/lib/admin/format'
import { adminAuditLogsKey, listAuditLogs, type AuditLogFilters } from '@/lib/admin/review-api'
import { withFieldMessage } from '@/lib/auth/form-errors'

const COLUMNS = [{ label: 'Action' }, { label: 'About' }, { label: 'Date' }, { label: 'Actor' }, { label: 'Reason' }, { label: 'Changes' }]
const FILTERS = ['action', 'actor', 'from', 'to'] as const
const hasChanges = (changes: unknown) => !!changes && typeof changes === 'object' && Object.keys(changes).length > 0

export function AdminAuditLogsPage() {
  usePageTitle('Audit logs')
  const [params, setParams] = useSearchParams()
  const filters: AuditLogFilters = Object.fromEntries(FILTERS.flatMap((key) => (params.get(key) ? [[key, params.get(key)]] : [])))
  const filtered = Object.keys(filters).length > 0
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: [...adminAuditLogsKey, filters, page], queryFn: () => listAuditLogs(filters, page), placeholderData: keepPreviousData })
  // A new key empties the fields, which keep their own text while typing.
  const [formKey, setFormKey] = useState(0)
  const apply = (next: Record<string, string>) => {
    setParams(next, { replace: true })
    setPage(1)
  }
  const search = (form: HTMLFormElement) => {
    const data = new FormData(form)
    apply(Object.fromEntries(FILTERS.flatMap((key) => {
      const value = String(data.get(key) ?? '').trim()
      return value ? [[key, value]] : []
    })))
  }
  const clear = () => {
    apply({})
    setFormKey(formKey + 1)
  }

  return (
    <AdminPage title="Audit logs" intro="Append-only history of administrative and system actions. Times are in Manila time.">
      <form key={formKey} role="search" className="grid gap-1.5" onSubmit={(event) => { event.preventDefault(); search(event.currentTarget) }}>
        <FilterBar>
          <FilterField label="Action code"><Input name="action" type="search" className="h-11" maxLength={100} aria-describedby="audit-action-hint" defaultValue={filters.action} /></FilterField>
          <FilterField label="Actor name or email"><Input name="actor" type="search" className="h-11" maxLength={100} defaultValue={filters.actor} /></FilterField>
          <FilterField label="From"><Input name="from" type="date" className="h-11" defaultValue={filters.from} /></FilterField>
          <FilterField label="To"><Input name="to" type="date" className="h-11" defaultValue={filters.to} /></FilterField>
          <Button type="submit" variant="outline" className="h-11">Search</Button>
        </FilterBar>
        <p id="audit-action-hint" className="text-sm text-muted-foreground">The action code is the small text under each action, or a part of it, for example supplier.verification</p>
      </form>
      {isFirstLoad(query) && <SkeletonTable label="Loading audit events…" columns={COLUMNS} />}
      {query.isError && <FormAlert error={withFieldMessage(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && (
        filtered
          ? <EmptyState action={<Button variant="outline" onClick={clear}>Clear filters</Button>}>No audit events match these filters.</EmptyState>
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
                  {hasChanges(log.changes) ? (
                    <details className="min-w-0">
                      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-strong md:min-h-8">View changes</summary>
                      <pre className="mt-1 text-xs break-words whitespace-pre-wrap">{JSON.stringify(log.changes, null, 2)}</pre>
                    </details>
                  ) : '—'}
                </Cell>
              </Row>
            ))}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['event', 'events']} onPage={setPage} />}
    </AdminPage>
  )
}

export default AdminAuditLogsPage

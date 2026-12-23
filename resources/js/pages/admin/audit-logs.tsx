import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, LoadingRows, Pagination } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { formatDateTime, humanize } from '@/lib/admin/format'
import { adminAuditLogsKey, listAuditLogs } from '@/lib/admin/review-api'

const COLUMNS = [{ label: 'Action' }, { label: 'About' }, { label: 'Date' }, { label: 'Actor' }, { label: 'Reason' }, { label: 'Changes' }]
const hasChanges = (changes: unknown) => !!changes && typeof changes === 'object' && Object.keys(changes).length > 0

export function AdminAuditLogsPage() {
  usePageTitle('Audit logs')
  const [action, setAction] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: [...adminAuditLogsKey, filter, page], queryFn: () => listAuditLogs(filter, page) })
  const apply = (value: string) => {
    setAction(value)
    setFilter(value.trim())
    setPage(1)
  }

  return (
    <AdminPage title="Audit logs" intro="Append-only history of administrative and system actions. Times are in Manila time.">
      <form role="search" className="grid max-w-xl gap-1.5" onSubmit={(event) => { event.preventDefault(); apply(action) }}>
        <Label htmlFor="audit-action">Action</Label>
        <div className="flex gap-2">
          <Input id="audit-action" type="search" className="h-11" aria-describedby="audit-action-hint" value={action} onChange={(event) => setAction(event.target.value)} />
          <Button type="submit" variant="outline" className="h-11">Search</Button>
        </div>
        <p id="audit-action-hint" className="text-sm text-muted-foreground">Action name or its start, for example supplier.verification</p>
      </form>
      {query.isPending && <LoadingRows label="Loading audit events…" />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.data.length === 0 && (
        filter
          ? <EmptyState action={<Button variant="outline" onClick={() => apply('')}>Clear search</Button>}>No audit events match “{filter}”.</EmptyState>
          : <EmptyState>No audit events yet.</EmptyState>
      )}
      {query.data && query.data.data.length > 0 && (
        <DataTable caption="Audit events" columns={COLUMNS}>
          {query.data.data.map((log) => (
            <Row key={log.row_ref}>
              <RowHeader><span className="break-all">{log.action}</span></RowHeader>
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
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['event', 'events']} onPage={setPage} />}
    </AdminPage>
  )
}

export default AdminAuditLogsPage

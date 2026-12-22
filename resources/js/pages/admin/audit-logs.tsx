import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminAuditLogsKey, listAuditLogs } from '@/lib/admin/review-api'

export function AdminAuditLogsPage() {
  usePageTitle('Audit logs')
  const [action, setAction] = useState('')
  const [filter, setFilter] = useState('')
  const query = useQuery({ queryKey: [...adminAuditLogsKey, filter], queryFn: () => listAuditLogs(filter) })

  return (
    <div className="grid gap-6 px-4 py-8 sm:px-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Audit logs</h1><p className="mt-1 text-sm text-muted-foreground">Append-only history of administrative and system actions.</p></header>
      <form className="flex max-w-xl gap-2" onSubmit={(event) => { event.preventDefault(); setFilter(action.trim()) }}>
        <Input value={action} onChange={(event) => setAction(event.target.value)} placeholder="Filter by action, e.g. supplier.verification" />
        <button type="submit" className="h-11 rounded-md border border-border px-4 text-sm font-medium">Search</button>
      </form>
      {query.isPending && <p className="text-sm text-muted-foreground">Loading audit events…</p>}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted text-left"><tr>
              <th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Action</th><th className="px-4 py-3 font-medium">Reason</th><th className="px-4 py-3 font-medium">Changes</th>
            </tr></thead>
            <tbody>
              {query.data.data.map((log) => (
                <tr key={log.row_ref} className="border-t border-border align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{log.created_at ? new Date(log.created_at).toLocaleString() : '—'}</td>
                  <td className="px-4 py-3"><p>{log.actor ?? 'System'}</p><p className="text-xs text-muted-foreground">{log.actor_role ?? '—'}</p></td>
                  <td className="px-4 py-3 font-medium">{log.action}</td>
                  <td className="max-w-xs whitespace-pre-wrap px-4 py-3">{log.reason ?? '—'}</td>
                  <td className="max-w-sm px-4 py-3"><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(log.changes, null, 2)}</pre></td>
                </tr>
              ))}
            </tbody>
          </table>
          {query.data.data.length === 0 && <p className="p-5 text-sm text-muted-foreground">No audit events found.</p>}
        </div>
      )}
    </div>
  )
}

export default AdminAuditLogsPage

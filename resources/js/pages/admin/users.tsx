import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { Link } from '@inertiajs/react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { Loading, SkeletonTable, SkeletonText, Updating } from '@/components/skeletons'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { isFirstLoad } from '@/lib/keep-previous'
import { toApiError } from '@/lib/api'
import { formatDate, formatDateTime, humanize } from '@/lib/admin/format'
import { publicationReviewUrl } from '@/lib/admin/review-api'
import { reviewRequestsKey } from '@/lib/admin/review-requests-api'
import { adminUsersKey, changeUserStatus, getUser, listUsers, USER_ROLE_LABEL, type AdminUser, type AdminUserDetail } from '@/lib/admin/users-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toast } from '@/lib/toast'

const COLUMNS = [{ label: 'Name' }, { label: 'Role' }, { label: 'Status' }, { label: 'Joined' }, { label: 'Last sign-in' }, { label: 'Actions', srOnly: true }]
const NO_FILTERS = { q: '', role: '', status: '' }
const roles = (user: AdminUser) => user.roles.map((role) => USER_ROLE_LABEL[role] ?? role).join(', ') || '—'
const statusLabel = (status: AdminUser['status']) => (status === 'deactivated' ? 'Deleted by user' : humanize(status))
/** Lists mask personal data (UI_UX_GUIDELINES §12); the audited View dialog shows the full address. */
const maskEmail = (email: string) => {
  const at = email.lastIndexOf('@')
  return at > 0 ? `${email[0]}***${email.slice(at)}` : '***'
}

function UserDetails({ user, onChange }: { user: AdminUserDetail; onChange: () => void }) {
  const facts = [
    ['Role', roles(user)],
    ['Joined', formatDateTime(user.created_at)],
    ['Last sign-in', formatDateTime(user.last_login_at)],
    ['Inquiries sent', user.inquiries_count.toLocaleString('en-PH')],
    ['Event requests', user.event_requests_count.toLocaleString('en-PH')],
  ]
  return (
    <div className="grid gap-5 text-sm">
      <StatusPill status={user.status} label={statusLabel(user.status)} />
      <dl className="grid gap-2">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
      {user.businesses.length > 0 && (
        <section aria-labelledby="user-businesses">
          <h3 id="user-businesses" className="font-semibold">Businesses</h3>
          <ul className="mt-2 grid gap-2">
            {user.businesses.map((business) => (
              <li key={business.id} className="flex items-center justify-between gap-4">
                <Link href={publicationReviewUrl(business.id)} className="min-w-0 break-words text-brand-strong underline">{business.name}</Link>
                <StatusPill status={business.status} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {user.history.length > 0 && (
        <section aria-labelledby="user-history">
          <h3 id="user-history" className="font-semibold">Suspension history</h3>
          <ul className="mt-2 grid gap-3">
            {user.history.map((entry) => (
              <li key={`${entry.action}-${entry.created_at}`}>
                <p>{entry.action === 'user.suspended' ? 'Suspended' : 'Reinstated'} by {entry.actor ?? 'System'} · {formatDateTime(entry.created_at)}</p>
                {entry.reason && <p className="break-words whitespace-pre-line text-muted-foreground">{entry.reason}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {user.can_change_status && (
        <Button variant={user.status === 'active' ? 'destructive' : 'default'} size="lg" className="justify-self-start" onClick={onChange}>
          {user.status === 'active' ? 'Suspend account' : 'Reinstate account'}
        </Button>
      )}
    </div>
  )
}

/** User accounts (M33): find an account, see its use of the platform, suspend or reinstate it. */
export function AdminUsersPage() {
  usePageTitle('Users')
  const client = useQueryClient()
  // "?q=" comes from a review request (O-05).
  const { params, page, change: changeParams, filter } = useListParams()
  const filters = { q: params.get('q') ?? '', role: params.get('role') ?? '', status: params.get('status') ?? '', page }
  const [text, setText] = useState(filters.q)
  const [selected, setSelected] = useState<AdminUser | null>(null)
  // Fixed when the dialog opens: a refresh after a conflict must not turn "Suspend" into "Reinstate".
  const [deciding, setDeciding] = useState<'suspend' | 'reinstate' | null>(null)
  const query = useQuery({ queryKey: [...adminUsersKey, filters], queryFn: () => listUsers(filters), placeholderData: keepPreviousData })
  // Each opening is recorded in the audit log, so it is not repeated in the background.
  const details = useQuery({
    queryKey: [...adminUsersKey, 'detail', selected?.id], queryFn: () => getUser(selected!.id), enabled: !!selected,
    staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false,
  })
  const filtered = !!(filters.q || filters.role || filters.status)
  const user = details.data
  const suspending = deciding === 'suspend'
  const [takeOffline, setTakeOffline] = useState(false)
  const change = useMutation({
    mutationFn: (reason: string) => changeUserStatus(user!.id, deciding!, reason, deciding === 'suspend' && takeOffline),
    onSuccess: (updated) => {
      toast(`${updated.name} is ${updated.status === 'suspended' ? 'suspended' : 'active again'}.`)
      setDeciding(null)
      setSelected(null)
    },
    // After a refusal another admin may have acted first, so the open account reloads too (one more audited view).
    onSettled: (_, error) => {
      void client.invalidateQueries({ queryKey: adminUsersKey, predicate: ({ queryKey }) => !!error || queryKey[2] !== 'detail' })
      void client.invalidateQueries({ queryKey: reviewRequestsKey })
    },
  })

  return (
    <AdminPage title="Users" intro="Customer, supplier and admin accounts. Searches and opened accounts are recorded in the audit log.">
      <FilterBar className="grid-cols-2">
        <form role="search" className="col-span-2 grid gap-1.5 sm:w-80" onSubmit={(event) => { event.preventDefault(); filter({ q: text.trim() }) }}>
          <label htmlFor="user-search" className="text-sm font-medium">Name or email</label>
          <div className="flex gap-2">
            <Input id="user-search" type="search" maxLength={100} className="h-11" value={text} onChange={(event) => setText(event.target.value)} />
            <Button type="submit" variant="outline" className="h-11">Search</Button>
          </div>
        </form>
        <FilterField label="Role">
          <select value={filters.role} onChange={(event) => filter({ role: event.target.value })} className={controlClass}>
            <option value="">All roles</option>
            {Object.entries(USER_ROLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Status">
          <select value={filters.status} onChange={(event) => filter({ status: event.target.value })} className={controlClass}>
            <option value="">All statuses</option>
            {(['active', 'suspended', 'deactivated'] as const).map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      {isFirstLoad(query) && <SkeletonTable label="Loading users…" columns={COLUMNS} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && (
        filtered
          ? <EmptyState action={<Button variant="outline" className="h-11" onClick={() => { setText(''); filter(NO_FILTERS) }}>Clear filters</Button>}>No users match these filters.</EmptyState>
          : <EmptyState>No users yet.</EmptyState>
      )}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Users" columns={COLUMNS}>
            {query.data.data.map((item) => (
              <Row key={item.id}>
                <RowHeader><span className="break-words">{item.name}</span><span className="block text-sm font-normal break-all text-muted-foreground">{maskEmail(item.email)}</span></RowHeader>
                <Cell label="Role">{roles(item)}</Cell>
                <Cell label="Status"><StatusPill status={item.status} label={statusLabel(item.status)} /></Cell>
                <Cell label="Joined" className="md:whitespace-nowrap">{formatDate(item.created_at)}</Cell>
                <Cell label="Last sign-in" className="md:whitespace-nowrap">{formatDate(item.last_login_at)}</Cell>
                <ActionsCell><Button size="sm" variant="outline" className={rowButtonClass} aria-label={`View ${item.name}`} onClick={() => { change.reset(); setSelected(item) }}>View</Button></ActionsCell>
              </Row>
            ))}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['user', 'users']} onPage={(next) => changeParams({ page: String(next) })} />}

      <Dialog open={!!selected && !deciding} onOpenChange={(open) => { if (!open) setSelected(null) }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="break-words">{selected?.name}</DialogTitle>
            <DialogDescription className="break-all">{user?.email ?? (selected && maskEmail(selected.email))}</DialogDescription>
          </DialogHeader>
          {details.isError ? <FormAlert error={toApiError(details.error)} onRetry={() => void details.refetch()} />
            : user ? <UserDetails user={user} onChange={() => { change.reset(); setTakeOffline(false); setDeciding(user.status === 'active' ? 'suspend' : 'reinstate') }} /> : <Loading label="Loading account…"><SkeletonText lines={5} className="gap-3" /></Loading>}
        </DialogContent>
      </Dialog>
      <ReasonDialog
        open={deciding !== null}
        title={suspending ? 'Suspend account' : 'Reinstate account'}
        description={<>
          <span className="mb-1 block font-medium text-foreground">{user?.name} ({user?.email})</span>
          {suspending
            ? <>They are signed out and cannot sign in until you reinstate the account. {user?.roles.some((role) => role.includes('admin')) ? 'Tell them why yourself: an admin account does not show the reason.' : 'They read this reason when they try to sign in and can ask for a review, so do not name who reported them.'}{!!user?.businesses.length && <> Their business profile stays online unless you tick the box below. Open it in Publication review:{' '}
              {user.businesses.map((business, index) => (
                <Fragment key={business.id}>{index > 0 && ', '}<a href={publicationReviewUrl(business.id)} target="_blank" rel="noreferrer" className="text-brand-strong underline">{business.name}</a></Fragment>
              ))}.</>}</>
            : 'They can sign in and use the platform again.'}
        </>}
        extra={suspending && user?.businesses.some((business) => business.status === 'published') && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={takeOffline} onChange={(event) => setTakeOffline(event.target.checked)} className="size-5 shrink-0 accent-primary" />
            <span>Also unpublish the businesses they own. Reinstating the account does not publish them again.</span>
          </label>
        )}
        label="Reason"
        confirmLabel={suspending ? 'Suspend account' : 'Reinstate account'}
        destructive={suspending}
        pending={change.isPending}
        error={change.isError ? toApiError(change.error) : null}
        onConfirm={(reason) => change.mutate(reason)}
        onClose={() => setDeciding(null)}
      />
    </AdminPage>
  )
}

export default AdminUsersPage

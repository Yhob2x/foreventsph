import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass } from '@/components/admin/control-class'
import { Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { QueueSearch } from '@/components/admin/queue-search'
import { StatTile } from '@/components/admin/stat-tile'
import { StatusPill } from '@/components/admin/status-badge'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonStats, SkeletonTable, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDateTime, humanize } from '@/lib/admin/format'
import { adminSupportKey, getSupportStats, listSupport, STATUS_LABEL, SUPPORT_PRIORITIES, USER_TYPE_LABEL, type SupportFilters, type SupportTicket } from '@/lib/admin/support-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'
import { duration } from '@/lib/format/duration'
import { isFirstLoad } from '@/lib/keep-previous'
import { SUPPORT_CATEGORIES, SUPPORT_STATUSES } from '@/lib/support'

const VIEWS = [['needs_answer', 'Needs an answer'], ['unassigned', 'Unassigned'], ['all', 'All']] as const
const SORTS = [['', 'Default'], ['updated-desc', 'Last updated'], ['created-desc', 'Newest'], ['created-asc', 'Oldest'], ['priority-desc', 'Highest priority'], ['priority-asc', 'Lowest priority'], ['status-asc', 'Status'], ['subject-asc', 'Subject, A to Z'], ['number-asc', 'Ticket number']] as const
const COLUMNS = ['Ticket', 'From', 'Category', 'Priority', 'Assigned to', 'Status', 'Created', 'Last updated'].map((label) => ({ label }))
const FILTERS = ['status', 'category', 'priority', 'from', 'to', 'q'] as const
const statsGrid = 'grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5'

function Overview() {
  const stats = useQuery({ queryKey: [...adminSupportKey, 'stats'], queryFn: getSupportStats })
  if (stats.isPending) return <Loading label="Loading the overview…"><SkeletonStats count={9} className={statsGrid} /></Loading>
  if (!stats.data) return <FormAlert error={toApiError(stats.error)} onRetry={() => void stats.refetch()} />
  const { total, by_status: status, unassigned, average_first_response_seconds: first, average_resolution_seconds: resolution } = stats.data
  return (
    <dl aria-label="Overview" className={statsGrid}>
      <StatTile label="Total tickets" value={total} />
      <StatTile label="New" value={status.new} />
      <StatTile label="Unassigned" value={unassigned} detail="Not resolved or closed" />
      <StatTile label="In progress" value={status.in_progress} />
      <StatTile label="Waiting for customer" value={status.waiting_for_customer} />
      <StatTile label="Resolved" value={status.resolved} />
      <StatTile label="Closed" value={status.closed} />
      <StatTile label="Average first answer" value={first === null ? null : duration(first)} />
      <StatTile label="Average time to resolve" value={resolution === null ? null : duration(resolution)} />
    </dl>
  )
}

function TicketRow({ ticket }: { ticket: SupportTicket }) {
  return (
    <Row>
      <RowHeader>
        <Link href={`/admin/support/${ticket.id}`} className="block min-w-52 py-1 hover:underline">
          <span className={`block break-words ${ticket.unread > 0 ? 'font-semibold' : ''}`}>{ticket.subject}</span>
          <span className="block text-xs font-normal text-muted-foreground">{ticket.number}</span>
        </Link>
        {ticket.unread > 0 && <span className="mt-1 inline-block rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">{ticket.unread} unread</span>}
      </RowHeader>
      <Cell label="From"><span className="min-w-0 max-md:text-right"><span className="block break-words">{ticket.name ?? 'Visitor'}</span><span className="block text-xs text-muted-foreground">{USER_TYPE_LABEL[ticket.user_type]}</span></span></Cell>
      <Cell label="Category">{SUPPORT_CATEGORIES[ticket.category].label}</Cell>
      <Cell label="Priority"><StatusPill status={ticket.priority} /></Cell>
      <Cell label="Assigned to">{ticket.assigned_admin ?? <span className="text-muted-foreground">Nobody</span>}</Cell>
      <Cell label="Status"><StatusPill status={ticket.status} label={STATUS_LABEL[ticket.status]} /></Cell>
      <Cell label="Created">{formatDateTime(ticket.created_at)}</Cell>
      <Cell label="Last updated">{formatDateTime(ticket.updated_at)}</Cell>
    </Row>
  )
}

/** Customer support (WP-9.18): tickets of customers and suppliers, and questions visitors sent through Help (WP-9.15). */
export function AdminSupportPage() {
  usePageTitle('Customer support')
  const { params, page, change, filter } = useListParams()
  const status = params.get('status') || 'needs_answer'
  const sort = params.get('sort') ?? ''
  const filters: SupportFilters = {}
  // Without a filter the key is the one of useAdminQueues, so the data is shared.
  for (const key of FILTERS) if (params.get(key)) filters[key] = params.get(key)!
  if (sort) [filters.sort, filters.direction] = sort.split('-')
  const query = useQuery({ queryKey: [...adminSupportKey, 'list', filters, page], queryFn: () => listSupport(filters, page), placeholderData: keepPreviousData })
  const narrowed = FILTERS.some((key) => key !== 'status' && params.get(key))
  const select = (key: string, label: string, options: readonly (readonly [string, string])[], value = params.get(key) ?? '') => (
    <FilterField label={label}>
      <select value={value} onChange={(event) => filter({ [key]: event.target.value })} className={controlClass}>{options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}</select>
    </FilterField>
  )
  const day = (key: 'from' | 'to', label: string) => (
    <FilterField label={label}><input type="date" value={params.get(key) ?? ''} min={key === 'to' ? params.get('from') ?? undefined : undefined} max={key === 'from' ? params.get('to') ?? undefined : undefined} onChange={(event) => filter({ [key]: event.target.value })} className={controlClass} /></FilterField>
  )

  return (
    <AdminPage title="Customer support" intro="Tickets from customers and suppliers, and questions visitors sent through Help. Visitors get your answer in Help, and by email.">
      <StatusChips label="Show" value={status} options={VIEWS} onChange={(value) => filter({ status: value === 'needs_answer' ? '' : value })} />
      <FilterBar className="grid-cols-2">
        <FilterField label="Search"><QueueSearch value={params.get('q') ?? ''} onSearch={(q) => filter({ q })} /></FilterField>
        {select('status', 'Status', [[VIEWS.some(([view]) => view === status) ? status : 'all', 'Any status'], ...SUPPORT_STATUSES.map((value) => [value, STATUS_LABEL[value]] as const)], status)}
        {select('category', 'Category', [['', 'All categories'], ...Object.entries(SUPPORT_CATEGORIES).map(([value, { label }]) => [value, label] as const)])}
        {select('priority', 'Priority', [['', 'All priorities'], ...SUPPORT_PRIORITIES.map((value) => [value, humanize(value)] as const)])}
        {day('from', 'Created from')}
        {day('to', 'Created to')}
        {select('sort', 'Sort by', SORTS)}
        {(narrowed || sort) && <Button variant="ghost" className="h-11 self-end" onClick={() => filter({ category: '', priority: '', from: '', to: '', q: '', sort: '' })}>Clear filters</Button>}
      </FilterBar>
      {isFirstLoad(query) && <SkeletonTable label="Loading tickets…" columns={COLUMNS} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState action={narrowed && status !== 'all' && <Button variant="outline" className="h-11" onClick={() => filter({ status: 'all' })}>Look in all tickets</Button>}>{narrowed ? 'No tickets match these filters.' : status === 'needs_answer' ? 'Nobody is waiting for an answer.' : 'No tickets here.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Support tickets" columns={COLUMNS}>{query.data.data.map((ticket) => <TicketRow key={ticket.id} ticket={ticket} />)}</DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['ticket', 'tickets']} onPage={(next) => change({ page: String(next) })} />}
      {/* After the list: who waits for an answer comes first. */}
      <Overview />
    </AdminPage>
  )
}

export default AdminSupportPage

import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { QueueSearch } from '@/components/admin/queue-search'
import { StatusPill } from '@/components/admin/status-badge'
import { StatusChips } from '@/components/admin/status-chips'
import { SkeletonTable, Updating } from '@/components/skeletons'
import { FormAlert } from '@/components/auth/form-alert'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDateTime, humanize } from '@/lib/admin/format'
import { adminInquiriesKey, listAdminInquiries } from '@/lib/admin/inquiries-api'
import { publicationReviewUrl } from '@/lib/admin/review-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'
import { isFirstLoad } from '@/lib/keep-previous'

const COLUMNS = [{ label: 'Supplier' }, { label: 'Sent' }, { label: 'Sender' }, { label: 'Status' }, { label: 'Spam score', align: 'right' as const }]
const link = 'inline-flex min-h-11 items-center text-brand-strong underline md:min-h-6'

/** Which businesses get inquiries and which inquiries look like spam (WP-9.33). */
export function AdminInquiriesPage() {
  usePageTitle('Inquiries')
  const { params, page, change, filter } = useListParams()
  const show = params.get('show') === 'spam' ? 'spam' : 'all'
  const q = params.get('q') ?? ''
  const query = useQuery({ queryKey: [...adminInquiriesKey, show, q, page], queryFn: () => listAdminInquiries(show, q, page), placeholderData: keepPreviousData })

  return (
    <AdminPage title="Inquiries" intro="To spot abuse. Names, contact details and messages are private, so they are not here. From 60 points an inquiry counts as spam and the supplier does not see it.">
      <StatusChips label="Which inquiries" value={show} options={[['all', 'All'], ['spam', 'Spam']]} onChange={(value) => filter({ show: value === 'spam' ? value : '' })} />
      <FilterBar>
        <FilterField label="Search by business name"><QueueSearch value={q} onSearch={(text) => filter({ q: text })} /></FilterField>
      </FilterBar>
      {isFirstLoad(query) && <SkeletonTable label="Loading inquiries…" columns={COLUMNS} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>{q ? 'No inquiries match that name.' : show === 'spam' ? 'No inquiry was marked as spam.' : 'No inquiries yet.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Inquiries" columns={COLUMNS}>
            {query.data.data.map((item) => (
              <Row key={item.id}>
                <RowHeader>{!item.supplier ? 'Deleted' : item.supplier.deleted ? `${item.supplier.name} (deleted)` : <Link href={publicationReviewUrl(item.supplier.id)} className={link}>{item.supplier.name}</Link>}</RowHeader>
                <Cell label="Sent" className="md:whitespace-nowrap">{formatDateTime(item.sent_at)}</Cell>
                <Cell label="Sender">{item.customer_id ? <Link href={`/admin/users?q=${encodeURIComponent(item.customer_id)}`} className={link}>Account</Link> : 'Guest'}</Cell>
                <Cell label="Status">{item.spam ? <StatusPill status="rejected" label="Spam" /> : <StatusPill status={item.status} />}{item.outcome && <span className="ml-2 text-muted-foreground">{humanize(item.outcome)}</span>}</Cell>
                <Cell label="Spam score" align="right">{item.spam_score}</Cell>
              </Row>
            ))}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['inquiry', 'inquiries']} onPage={(next) => change({ page: String(next) })} />}
    </AdminPage>
  )
}

export default AdminInquiriesPage

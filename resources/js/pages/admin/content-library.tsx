import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { PlusIcon } from 'dafyn'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { ContentTable, CONTENT_COLUMNS } from '@/components/admin/content/content-table'
import { ContentTabs } from '@/components/admin/content/content-tabs'
import { controlClass } from '@/components/admin/control-class'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { QueueSearch } from '@/components/admin/queue-search'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonTable } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { CONTENT_STATUSES, CONTENT_STATUS_LABEL, contentKey, getContentOptions, listContent } from '@/lib/admin/content-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'

const STATUSES = [['', 'All'], ...CONTENT_STATUSES.map((status) => [status, CONTENT_STATUS_LABEL[status]] as const)] as const
const NO_FILTERS = { status: '', category: '', type: '', q: '', from: '', to: '', sort: '' }

/** Every post with its state, except archived ones, which have their own filter. */
export function AdminContentLibraryPage() {
  usePageTitle('Content library')
  const { params, page, change, filter } = useListParams()
  const values = Object.fromEntries(Object.keys(NO_FILTERS).map((key) => [key, params.get(key) ?? ''])) as typeof NO_FILTERS
  const { sort, ...rest } = values
  const query = { ...Object.fromEntries(Object.entries(rest).filter(([, value]) => value)), ...(sort === 'title' ? { sort, direction: 'asc' } : sort ? { sort } : {}) }
  const options = useQuery({ queryKey: [...contentKey, 'options'], queryFn: getContentOptions })
  const posts = useQuery({ queryKey: [...contentKey, 'posts', query, page], queryFn: () => listContent(query, page), placeholderData: keepPreviousData })
  const filtered = Object.values(rest).some(Boolean)
  const types = options.data?.types.filter((type) => !values.category || type.category === values.category)
  return (
    <AdminPage title="Content library" intro="Posts from the Content Studio, with the data they were made from."
      actions={<Button asChild size="lg"><Link href="/admin/content/new"><PlusIcon aria-hidden="true" /> New post</Link></Button>}>
      <ContentTabs />
      <StatusChips label="Status" value={values.status} options={STATUSES} onChange={(status) => filter({ status })} />
      <FilterBar className="grid-cols-2">
        <FilterField label="Search"><QueueSearch value={values.q} onSearch={(q) => filter({ q })} /></FilterField>
        <FilterField label="Group">
          <select value={values.category} onChange={(event) => filter({ category: event.target.value, type: '' })} className={controlClass}>
            <option value="">All</option>
            {options.data?.categories.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Kind">
          <select value={values.type} onChange={(event) => filter({ type: event.target.value })} className={controlClass}>
            <option value="">All</option>
            {types?.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Made from"><input type="date" value={values.from} onChange={(event) => filter({ from: event.target.value })} className={controlClass} /></FilterField>
        <FilterField label="Made until"><input type="date" value={values.to} onChange={(event) => filter({ to: event.target.value })} className={controlClass} /></FilterField>
        <FilterField label="Order">
          <select value={values.sort} onChange={(event) => filter({ sort: event.target.value })} className={controlClass}>
            <option value="">Newest first</option>
            <option value="updated">Last changed first</option>
            <option value="title">By name</option>
          </select>
        </FilterField>
      </FilterBar>
      {posts.isError && <FormAlert error={toApiError(posts.error)} onRetry={() => void posts.refetch()} />}
      {posts.isPending && <SkeletonTable label="Loading posts…" columns={CONTENT_COLUMNS} rows={5} thumb />}
      {posts.data?.data.length === 0 && (filtered
        ? <EmptyState action={<Button variant="outline" className="h-11" onClick={() => filter(NO_FILTERS)}>Clear filters</Button>}>No posts match these filters.</EmptyState>
        : <EmptyState>No posts yet.</EmptyState>)}
      {!!posts.data?.data.length && <ContentTable posts={posts.data.data} />}
      {posts.data && <Pagination meta={posts.data.meta} page={page} noun={['post', 'posts']} onPage={(next) => change({ page: String(next) })} />}
    </AdminPage>
  )
}

export default AdminContentLibraryPage

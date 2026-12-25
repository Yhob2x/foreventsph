import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { QueueSearch } from '@/components/admin/queue-search'
import { SearchTermDialog } from '@/components/admin/search-term-dialog'
import { StatusBadge } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonTable, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { deleteSearchTerm, listSearchTerms, saveSearchTerm, searchTermsKey, TERM_KINDS, type SearchTerm } from '@/lib/admin/search-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'
import { isFirstLoad } from '@/lib/keep-previous'
import { toast } from '@/lib/toast'

const COLUMNS = [{ label: 'Customers type' }, { label: 'Use' }, { label: 'Meaning' }, { label: 'Status' }, { label: 'Actions', srOnly: true }]
const kindLabel = Object.fromEntries(TERM_KINDS)

/** The search dictionary (WP-9.8). `?add=` opens the form with the words of a search that found nothing (Search report). */
export function AdminSearchWordsPage() {
  usePageTitle('Search words')
  const client = useQueryClient()
  const { params, page, change, filter } = useListParams()
  const q = params.get('q') ?? ''
  const kind = TERM_KINDS.some(([value]) => value === params.get('kind')) ? params.get('kind')! : ''
  const add = params.get('add')
  const [editing, setEditing] = useState<SearchTerm | null>(null)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<SearchTerm | null>(null)
  const query = useQuery({ queryKey: [...searchTermsKey, q, kind, page], queryFn: () => listSearchTerms({ q, kind }, page), placeholderData: keepPreviousData })
  const refresh = () => void client.invalidateQueries({ queryKey: searchTermsKey })
  const toggle = useMutation({
    mutationFn: (term: SearchTerm) => saveSearchTerm(term.id, { is_active: !term.is_active }),
    onSuccess: (_, term) => toast(`“${term.phrase}” ${term.is_active ? 'deactivated' : 'activated'}.`),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (term: SearchTerm) => deleteSearchTerm(term.id),
    onSuccess: (_, term) => toast(`“${term.phrase}” deleted.`),
    onSettled: refresh,
  })
  const failed = toggle.error ?? remove.error
  const closeForm = () => {
    setAdding(false)
    setEditing(null)
    if (add) change({ add: '' }, { replace: true })
  }

  return (
    <AdminPage
      title="Search words"
      intro="Local words, short forms and misspellings the search understands. Changes work at once."
      actions={<Button size="lg" className="h-11" onClick={() => setAdding(true)}>Add search word</Button>}
    >
      <FilterBar>
        <FilterField label="Find a word"><QueueSearch value={q} onSearch={(text) => filter({ q: text })} /></FilterField>
        <FilterField label="Use">
          <select className={controlClass} value={kind} onChange={(event) => filter({ kind: event.target.value })}>
            <option value="">All</option>
            {TERM_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      {failed && <FormAlert error={toApiError(failed)} />}
      {isFirstLoad(query) && <SkeletonTable label="Loading search words…" columns={COLUMNS} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>{q || kind ? 'No search words match.' : 'No search words yet. Add the first one.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Search words" columns={COLUMNS}>
            {query.data.data.map((term) => (
              <Row key={term.id}>
                <RowHeader>{term.phrase}</RowHeader>
                <Cell label="Use">{kindLabel[term.kind]}</Cell>
                <Cell label="Meaning">{term.means}</Cell>
                <Cell label="Status"><StatusBadge active={term.is_active} /></Cell>
                <ActionsCell>
                  <Button variant="outline" size="sm" className={rowButtonClass} aria-label={`Edit ${term.phrase}`} onClick={() => setEditing(term)}>Edit</Button>
                  <Button variant="outline" size="sm" className={`${rowButtonClass} md:w-24`} aria-label={`${term.is_active ? 'Deactivate' : 'Activate'} ${term.phrase}`} disabled={toggle.isPending && toggle.variables?.id === term.id} onClick={() => toggle.mutate(term)}>
                    {term.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button variant="outline" size="sm" className={`${rowButtonClass} text-destructive hover:text-destructive`} aria-label={`Delete ${term.phrase}`} onClick={() => setDeleting(term)}>Delete</Button>
                </ActionsCell>
              </Row>
            ))}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['search word', 'search words']} onPage={(next) => change({ page: String(next) })} />}

      {(adding || editing || add) && <SearchTermDialog key={editing?.id ?? 'new'} term={editing} phrase={add ?? ''} onClose={closeForm} />}
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${deleting?.phrase}”?`}
        description="The search forgets it at once. To switch it off but keep it, deactivate it instead."
        confirmLabel="Delete search word"
        onConfirm={() => { if (deleting) remove.mutate(deleting); setDeleting(null) }}
        onClose={() => setDeleting(null)}
      />
    </AdminPage>
  )
}

export default AdminSearchWordsPage

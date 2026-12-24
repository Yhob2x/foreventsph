import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader, type Column } from '@/components/admin/data-table'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyState, Notice } from '@/components/admin/list-states'
import { useSearchParams } from '@/hooks/use-search-params'
import { StatusBadge } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonTable, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import {
  adminTaxonomyKey,
  listAdminLocations,
  updateAdminLocation,
  type AdminLocation,
  type LocationFilters,
  type LocationType,
} from '@/lib/taxonomy/api'

const TYPE_LABEL: Record<LocationType, string> = {
  region: 'Region',
  province: 'Province',
  city: 'City',
  municipality: 'Municipality',
  barangay: 'Barangay',
}

const COLUMNS: Column[] = [
  { label: 'Name' }, { label: 'Type' }, { label: 'Province' }, { label: 'Suppliers', align: 'right' }, { label: 'Status' }, { label: 'Actions', srOnly: true },
]

/**
 * Location activation (M13). Places come from the official PSGC import only (Negros);
 * admins switch them on as the service expands from Kabankalan City.
 */
const FIRST_PLACES = 20

export function AdminLocationsPage() {
  usePageTitle('Locations')
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()

  const filters: LocationFilters = {
    type: (params.get('type') as LocationType | null) ?? undefined,
    active: (params.get('active') as '1' | '0' | null) ?? undefined,
    q: params.get('q') ?? undefined,
  }

  const query = useQuery({
    queryKey: [...adminTaxonomyKey('locations'), filters],
    queryFn: () => listAdminLocations(filters),
    placeholderData: keepPreviousData,
  })

  const toggle = useMutation({
    mutationFn: (location: AdminLocation) => updateAdminLocation(location.slug, { is_active: !location.is_active }),
    onSuccess: (_, location) => {
      setDone(`${location.name} ${location.is_active ? 'deactivated' : 'activated'}.`)
      void queryClient.invalidateQueries({ queryKey: adminTaxonomyKey('locations') })
    },
  })
  const [hiding, setHiding] = useState<AdminLocation | null>(null)
  const offline = hiding?.offline_if_hidden_count ?? 0
  const [done, setDone] = useState('')
  // About 60 places as stacked cards made the phone page 15,000 px tall; a search or filter still covers them all.
  const [showAll, setShowAll] = useState(false)
  const saving = (location: AdminLocation) => toggle.isPending && toggle.variables?.slug === location.slug
  // Hiding a place suppliers serve takes it out of search, so ask first.
  const onToggle = (location: AdminLocation) => {
    setDone('')
    if (location.is_active && location.supplier_count > 0) setHiding(location)
    else toggle.mutate(location)
  }
  // Active places first; sort() is stable, so the server's order holds within each group.
  const places = [...(query.data ?? [])].sort((a, b) => Number(b.is_active) - Number(a.is_active))
  const loading = query.isPending || (query.isPlaceholderData && places.length === 0)
  const activeCount = places.filter((location) => location.is_active).length

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  // A new key empties the search field, which keeps its own text while typing.
  const [formKey, setFormKey] = useState(0)
  const clearFilters = () => {
    setParams({}, { replace: true })
    setFormKey(formKey + 1)
  }

  return (
    <AdminPage
      title="Locations"
      intro="Places come from the official PSGC list for Negros. Activate a place to let customers search it and suppliers list it as a service area."
    >
      <form key={formKey} role="search" onSubmit={(event) => event.preventDefault()}>
        <FilterBar>
          <FilterField label="Search by name">
            <Input type="search" className="h-11" defaultValue={filters.q} onChange={(event) => setFilter('q', event.target.value.trim())} />
          </FilterField>
          <FilterField label="Type">
            <select className={controlClass} value={filters.type ?? ''} onChange={(event) => setFilter('type', event.target.value)}>
              <option value="">All types</option>
              <option value="province">Province</option>
              <option value="city">City</option>
              <option value="municipality">Municipality</option>
            </select>
          </FilterField>
          <FilterField label="Status">
            <select className={controlClass} value={filters.active ?? ''} onChange={(event) => setFilter('active', event.target.value)}>
              <option value="">All</option>
              <option value="1">Active</option>
              <option value="0">Inactive</option>
            </select>
          </FilterField>
        </FilterBar>
      </form>

      <Notice>{done}</Notice>
      {toggle.isError && <FormAlert error={toApiError(toggle.error)} />}
      {loading && <SkeletonTable label="Loading locations…" columns={COLUMNS} rows={6} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!loading && query.data?.length === 0 && (
        params.toString()
          ? <EmptyState action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>}>No places match these filters.</EmptyState>
          : <EmptyState>No places are loaded yet. Import the official PSGC list with php artisan locations:import-psgc.</EmptyState>
      )}

      {query.isSuccess && query.data.length > 0 && (
        <p className="text-sm text-muted-foreground tabular-nums">
          {places.length.toLocaleString('en-PH')} {places.length === 1 ? 'place' : 'places'}, {activeCount.toLocaleString('en-PH')} active
        </p>
      )}
      {query.isSuccess && query.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Locations" columns={COLUMNS}>
            {(showAll ? places : places.slice(0, FIRST_PLACES)).map((location) => (
              <Row key={location.slug}>
                <RowHeader>{location.name}</RowHeader>
                <Cell label="Type">{TYPE_LABEL[location.type]}</Cell>
                <Cell label="Province" className="text-muted-foreground">{location.parent?.name ?? '—'}</Cell>
                <Cell label="Suppliers" align="right">{location.supplier_count}</Cell>
                <Cell label="Status"><StatusBadge active={location.is_active} /></Cell>
                <ActionsCell>
                  <Button
                    variant="outline"
                    size="sm"
                    className={rowButtonClass}
                    aria-label={`${location.is_active ? 'Deactivate' : 'Activate'} ${location.name}`}
                    disabled={saving(location)}
                    onClick={() => onToggle(location)}
                  >
                    {saving(location) ? 'Saving…' : location.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </ActionsCell>
              </Row>
            ))}
          </DataTable>
        </Updating>
      )}
      {query.isSuccess && !showAll && places.length > FIRST_PLACES && (
        <Button variant="outline" className="h-11 justify-self-start" onClick={() => setShowAll(true)}>Show all {places.length.toLocaleString('en-PH')} places</Button>
      )}
      <ConfirmDialog
        open={hiding !== null}
        title={`Hide ${hiding?.name}?`}
        description={`Customers can no longer search it, and ${hiding?.supplier_count} ${hiding?.supplier_count === 1 ? 'supplier loses' : 'suppliers lose'} it as a service area in search.${offline > 0 ? ` ${offline} ${offline === 1 ? 'goes' : 'go'} offline completely until they choose another.` : ''} You can activate it again later.`}
        confirmLabel="Deactivate place"
        onConfirm={() => {
          if (hiding) toggle.mutate(hiding)
          setHiding(null)
        }}
        onClose={() => setHiding(null)}
      />
    </AdminPage>
  )
}

export default AdminLocationsPage

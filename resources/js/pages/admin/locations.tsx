import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader, type Column } from '@/components/admin/data-table'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyState } from '@/components/admin/list-states'
import { OpenTownDialog, type OpenTown } from '@/components/admin/open-town-dialog'
import { QueueSearch } from '@/components/admin/queue-search'
import { StatusBadge } from '@/components/admin/status-badge'
import { TownReadinessPanel } from '@/components/admin/town-readiness'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonTable, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import {
  adminTaxonomyKey,
  getTownReadiness,
  listAdminLocations,
  townReadinessKey,
  updateAdminLocation,
  type AdminLocation,
  type LocationFilters,
  type LocationType,
} from '@/lib/taxonomy/api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toast } from '@/lib/toast'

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
/** Reopening the first town asks nothing (App\Services\Analytics\TownReadiness::HOME). */
const FIRST_TOWN = 'kabankalan-city'

export function AdminLocationsPage() {
  usePageTitle('Locations')
  const { params, filter } = useListParams()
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
    mutationFn: ({ location, opening }: { location: AdminLocation; opening?: OpenTown }) => updateAdminLocation(location.slug, { is_active: !location.is_active, ...opening }),
    // The figures may have changed since the page opened, and with them what the form must ask.
    onError: () => void queryClient.invalidateQueries({ queryKey: townReadinessKey }),
    onSuccess: (_, { location }) => {
      setOpening(null)
      toast(`${location.name} ${location.is_active ? 'deactivated' : 'activated'}.`)
      void queryClient.invalidateQueries({ queryKey: adminTaxonomyKey('locations') })
      void queryClient.invalidateQueries({ queryKey: townReadinessKey })
    },
  })
  const readiness = useQuery({ queryKey: townReadinessKey, queryFn: getTownReadiness })
  const [opening, setOpening] = useState<AdminLocation | null>(null)
  const [hiding, setHiding] = useState<AdminLocation | null>(null)
  const offline = hiding?.offline_if_hidden_count ?? 0
  // About 60 places as stacked cards made the phone page 15,000 px tall; a search or filter still covers them all.
  const [showAll, setShowAll] = useState(false)
  const saving = (location: AdminLocation) => toggle.isPending && toggle.variables?.location.slug === location.slug
  // Hiding a place suppliers serve takes it out of search, and opening another town is a step of its own (BR-046): ask first.
  const onToggle = (location: AdminLocation) => {
    if (location.is_active && location.supplier_count > 0) setHiding(location)
    else if (!location.is_active && location.slug !== FIRST_TOWN && (location.type === 'city' || location.type === 'municipality')) {
      toggle.reset()
      setOpening(location)
    } else toggle.mutate({ location })
  }
  // Active places first; sort() is stable, so the server's order holds within each group.
  const places = [...(query.data ?? [])].sort((a, b) => Number(b.is_active) - Number(a.is_active))
  const loading = query.isPending || (query.isPlaceholderData && places.length === 0)
  const activeCount = places.filter((location) => location.is_active).length

  return (
    <AdminPage
      title="Locations"
      intro="Places come from the official PSGC list for Negros. Activate a place to let customers search it and suppliers list it as a service area."
    >
      {readiness.isPending && <div className="skeleton h-72 rounded-xl" />}
      {readiness.isError && <FormAlert error={toApiError(readiness.error)} onRetry={() => void readiness.refetch()} />}
      {readiness.data && <TownReadinessPanel data={readiness.data} />}
      <FilterBar className="grid-cols-2">
        <div className="col-span-2 sm:contents"><FilterField label="Search by name"><QueueSearch value={filters.q ?? ''} onSearch={(text) => filter({ q: text })} /></FilterField></div>
        <FilterField label="Type">
          <select className={controlClass} value={filters.type ?? ''} onChange={(event) => filter({ type: event.target.value })}>
            <option value="">All types</option>
            <option value="province">Province</option>
            <option value="city">City</option>
            <option value="municipality">Municipality</option>
          </select>
        </FilterField>
        <FilterField label="Status">
          <select className={controlClass} value={filters.active ?? ''} onChange={(event) => filter({ active: event.target.value })}>
            <option value="">All</option>
            <option value="1">Active</option>
            <option value="0">Inactive</option>
          </select>
        </FilterField>
      </FilterBar>

      {toggle.isError && !opening && <FormAlert error={toApiError(toggle.error)} />}
      {loading && <SkeletonTable label="Loading locations…" columns={COLUMNS} rows={6} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!loading && query.data?.length === 0 && (
        params.toString()
          ? <EmptyState action={<Button variant="outline" className="h-11" onClick={() => filter({ q: '', type: '', active: '' })}>Clear filters</Button>}>No places match these filters.</EmptyState>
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
      {opening && (
        <OpenTownDialog key={opening.slug} name={opening.name} gate={readiness.data?.gate.met ? 'met' : readiness.data ? 'unmet' : 'unknown'} pending={toggle.isPending} error={toggle.isError ? withFieldMessage(toggle.error) : null}
          onConfirm={(values) => toggle.mutate({ location: opening, opening: values })} onClose={() => { toggle.reset(); setOpening(null) }} />
      )}
      <ConfirmDialog
        open={hiding !== null}
        title={`Hide ${hiding?.name}?`}
        description={`Customers can no longer search it, and ${hiding?.supplier_count} ${hiding?.supplier_count === 1 ? 'supplier loses' : 'suppliers lose'} it as a service area in search.${offline > 0 ? ` ${offline} ${offline === 1 ? 'goes' : 'go'} offline completely until they choose another.` : ''} You can activate it again later.`}
        confirmLabel="Deactivate place"
        onConfirm={() => {
          if (hiding) toggle.mutate({ location: hiding })
          setHiding(null)
        }}
        onClose={() => setHiding(null)}
      />
    </AdminPage>
  )
}

export default AdminLocationsPage

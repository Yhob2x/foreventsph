import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from '@/hooks/use-search-params'
import { StatusBadge } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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

const selectClass =
  'h-11 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

/**
 * Location activation (M13). Places come from the official PSGC import only (Negros);
 * admins switch them on as the service expands from Kabankalan City.
 */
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
  })

  const toggle = useMutation({
    mutationFn: (location: AdminLocation) => updateAdminLocation(location.slug, { is_active: !location.is_active }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: adminTaxonomyKey('locations') }),
  })

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <div className="px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Locations</h1>
      <p className="mt-1 max-w-2xl text-muted-foreground">
        Places come from the official PSGC list for Negros. Activate a place to let customers search it and suppliers list
        it as a service area.
      </p>

      <form role="search" className="mt-6 flex flex-wrap items-end gap-4" onSubmit={(event) => event.preventDefault()}>
        <div className="grid gap-2">
          <Label htmlFor="loc-q">Search by name</Label>
          <Input
            id="loc-q"
            type="search"
            className="h-11 w-64"
            defaultValue={filters.q}
            onChange={(event) => setFilter('q', event.target.value.trim())}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="loc-type">Type</Label>
          <select id="loc-type" className={selectClass} value={filters.type ?? ''} onChange={(e) => setFilter('type', e.target.value)}>
            <option value="">All types</option>
            <option value="province">Province</option>
            <option value="city">City</option>
            <option value="municipality">Municipality</option>
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="loc-active">Status</Label>
          <select
            id="loc-active"
            className={selectClass}
            value={filters.active ?? ''}
            onChange={(e) => setFilter('active', e.target.value)}
          >
            <option value="">All</option>
            <option value="1">Active</option>
            <option value="0">Inactive</option>
          </select>
        </div>
      </form>

      {toggle.isError && (
        <div className="mt-6">
          <FormAlert error={toApiError(toggle.error)} />
        </div>
      )}
      {query.isPending && (
        <p role="status" aria-live="polite" className="mt-8 text-muted-foreground">
          Loading locations…
        </p>
      )}
      {query.isError && (
        <div className="mt-8">
          <FormAlert error={toApiError(query.error)} />
        </div>
      )}
      {query.isSuccess && query.data.length === 0 && (
        <p className="mt-8 text-muted-foreground">
          {params.toString()
            ? 'No places match these filters.'
            : 'No places are loaded yet. Import the official PSGC list with php artisan locations:import-psgc.'}
        </p>
      )}

      {query.isSuccess && query.data.length > 0 && (
        <div className="mt-8 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Locations</caption>
            <thead className="bg-muted text-left">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Name</th>
                <th scope="col" className="px-4 py-3 font-medium">Type</th>
                <th scope="col" className="px-4 py-3 font-medium">Province</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Suppliers</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((location) => (
                <tr key={location.slug} className="border-t border-border">
                  <th scope="row" className="px-4 py-3 text-left font-medium">{location.name}</th>
                  <td className="px-4 py-3">{TYPE_LABEL[location.type]}</td>
                  <td className="px-4 py-3 text-muted-foreground">{location.parent?.name ?? '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{location.supplier_count}</td>
                  <td className="px-4 py-3"><StatusBadge active={location.is_active} /></td>
                  <td className="px-4 py-2 text-right">
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-11"
                      aria-label={`${location.is_active ? 'Deactivate' : 'Activate'} ${location.name}`}
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate(location)}
                    >
                      {location.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default AdminLocationsPage

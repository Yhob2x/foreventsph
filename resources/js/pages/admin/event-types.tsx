import { TaxonomyManager } from '@/components/admin/taxonomy-manager'

export function AdminEventTypesPage() {
  return (
    <TaxonomyManager
      kind="event-types"
      title="Event types"
      noun="event type"
      intro="Inactive event types are hidden from customers. Event types in use cannot be deleted."
    />
  )
}

export default AdminEventTypesPage

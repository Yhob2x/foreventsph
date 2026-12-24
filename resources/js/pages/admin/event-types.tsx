import { Link } from '@inertiajs/react'
import { rowButtonClass } from '@/components/admin/control-class'
import { TaxonomyManager } from '@/components/admin/taxonomy-manager'
import { Button } from '@/components/ui/button'

export function AdminEventTypesPage() {
  return (
    <TaxonomyManager
      kind="event-types"
      title="Event types"
      noun="event type"
      intro="Inactive event types are hidden from customers. Event types in use cannot be deleted. Starter lists are what a new event plan of that type begins with."
      rowAction={(item) => (
        <Button asChild variant="outline" size="sm" className={rowButtonClass}>
          <Link href={`/admin/taxonomy/event-types/${item.slug}/starter`} aria-label={`Starter lists for ${item.name}`}>Starter lists</Link>
        </Button>
      )}
    />
  )
}

export default AdminEventTypesPage

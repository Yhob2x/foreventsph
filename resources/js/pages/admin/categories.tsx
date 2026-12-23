import { useState } from 'react'
import { CategoryAttributesDialog } from '@/components/admin/category-attributes-dialog'
import { rowButtonClass } from '@/components/admin/control-class'
import { TaxonomyManager } from '@/components/admin/taxonomy-manager'
import { Button } from '@/components/ui/button'

export function AdminCategoriesPage() {
  const [details, setDetails] = useState<{ slug: string; name: string } | null>(null)
  return (
    <>
      <TaxonomyManager
        kind="categories"
        title="Categories"
        noun="category"
        intro="Inactive categories are hidden from customers. Categories in use cannot be deleted. Details are what suppliers can state in each category."
        rowAction={(item) => (
          <Button variant="outline" size="sm" className={rowButtonClass} aria-label={`Details for ${item.name}`} onClick={() => setDetails({ slug: item.slug, name: item.name })}>
            Details
          </Button>
        )}
      />
      {details && <CategoryAttributesDialog category={details} onClose={() => setDetails(null)} />}
    </>
  )
}

export default AdminCategoriesPage

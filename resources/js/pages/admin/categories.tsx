import { useState } from 'react'
import { CategoryAttributesDialog } from '@/components/admin/category-attributes-dialog'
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
        intro="Inactive categories are hidden from customers. Categories in use cannot be deleted. Details are what suppliers state per category (WP-2.12)."
        rowAction={(item) => (
          <Button variant="outline" size="lg" className="h-11" aria-label={`Details for ${item.name}`} onClick={() => setDetails({ slug: item.slug, name: item.name })}>
            Details
          </Button>
        )}
      />
      {details && <CategoryAttributesDialog category={details} onClose={() => setDetails(null)} />}
    </>
  )
}

export default AdminCategoriesPage

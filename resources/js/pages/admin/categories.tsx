import { TaxonomyManager } from '@/components/admin/taxonomy-manager'

export function AdminCategoriesPage() {
  return (
    <TaxonomyManager
      kind="categories"
      title="Categories"
      noun="category"
      intro="Inactive categories are hidden from customers. Categories in use cannot be deleted."
    />
  )
}

export default AdminCategoriesPage

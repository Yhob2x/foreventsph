import { useQuery } from '@tanstack/react-query'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

/** Supplier services as options of a select, with one for "none". A service that was closed since keeps its name. */
export function useServiceOptions(current?: { slug: string; name: string } | null) {
  const { data = [] } = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const options = data.map((category) => ({ value: category.slug, label: category.name }))
  if (current && !data.some((category) => category.slug === current.slug)) options.unshift({ value: current.slug, label: current.name })
  return [{ value: '', label: 'None' }, ...options]
}

import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { SupplierCard } from '@/components/public/supplier-card'
import { listCategorySuppliers, similarSuppliers, type PublicSupplier } from '@/lib/public/discovery'

/** Other suppliers of the same main category, nearest first. Shows nothing while loading, on an error, or when there are none. */
export function SimilarSuppliers({ supplier }: { supplier: PublicSupplier }) {
  const category = supplier.categories[0]
  const query = useQuery({
    queryKey: ['similar-suppliers', category?.slug],
    queryFn: () => listCategorySuppliers(category.slug),
    enabled: !!category,
  })
  const list = similarSuppliers(supplier, query.data?.data ?? [])
  if (!category || list.length === 0) return null
  return (
    <section aria-labelledby="similar-heading" className="mt-14">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6">
        <h2 id="similar-heading" className="text-2xl font-semibold tracking-tight">More in {category.name}</h2>
        <Link href={`/categories/${category.slug}`} className="inline-flex min-h-11 items-center font-semibold text-brand-strong hover:underline">See all in {category.name}</Link>
      </div>
      <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 2xl:grid-cols-4">
        {list.map((other) => <SupplierCard key={other.slug} supplier={other} />)}
      </div>
    </section>
  )
}

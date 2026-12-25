import { Link } from '@inertiajs/react'
import { SupplierCard } from '@/components/public/supplier-card'
import { Button } from '@/components/ui/button'
import type { SupplierPage } from '@/lib/public/discovery'
export function SupplierResults({ result, clearHref, onPage }: { result: SupplierPage; clearHref: string; onPage: (page: number) => void }) {
  if (!result.data.length) return <div className="rounded-xl border border-border bg-muted/40 px-6 py-12 text-center"><h2 className="text-lg font-semibold">No suppliers found</h2><p className="mt-2 text-sm text-muted-foreground">Try another search or remove a filter.</p><Button asChild variant="outline" className="mt-5 h-11"><Link href={clearHref}>Clear filters</Link></Button></div>
  return <>
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{result.data.map(supplier => <SupplierCard key={supplier.slug} supplier={supplier} level={3} />)}</div>
    {result.meta.last_page > 1 && <nav aria-label="Supplier result pages" className="mt-10 flex items-center justify-between gap-4">
      <Button type="button" variant="outline" disabled={result.meta.current_page <= 1} onClick={() => onPage(result.meta.current_page - 1)} className="h-11">Previous</Button>
      <p className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page} · {result.meta.total} suppliers</p>
      <Button type="button" variant="outline" disabled={result.meta.current_page >= result.meta.last_page} onClick={() => onPage(result.meta.current_page + 1)} className="h-11">Next</Button>
    </nav>}
  </>
}

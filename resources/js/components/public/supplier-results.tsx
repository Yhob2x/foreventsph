import { Link } from '@inertiajs/react'
import { SupplierCard } from '@/components/public/supplier-card'
import type { SupplierPage } from '@/lib/public/discovery'
export function SupplierResults({ result, clearHref, onPage }: { result: SupplierPage; clearHref: string; onPage: (page: number) => void }) {
  if (!result.data.length) return <div className="rounded-xl border border-border bg-muted/40 px-6 py-12 text-center"><h2 className="text-lg font-semibold">No suppliers found</h2><p className="mt-2 text-sm text-muted-foreground">Try another search or remove a filter.</p><Link href={clearHref} className="mt-4 inline-flex min-h-11 items-center font-medium text-brand-strong underline underline-offset-4">Clear filters</Link></div>
  return <>
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{result.data.map(supplier => <SupplierCard key={supplier.slug} supplier={supplier} level={3} />)}</div>
    {result.meta.last_page > 1 && <nav aria-label="Supplier result pages" className="mt-10 flex items-center justify-between gap-4">
      <button type="button" disabled={result.meta.current_page <= 1} onClick={() => onPage(result.meta.current_page - 1)} className="min-h-11 rounded-lg border border-border px-4 text-sm disabled:opacity-40">Previous</button>
      <p className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page} · {result.meta.total} suppliers</p>
      <button type="button" disabled={result.meta.current_page >= result.meta.last_page} onClick={() => onPage(result.meta.current_page + 1)} className="min-h-11 rounded-lg border border-border px-4 text-sm disabled:opacity-40">Next</button>
    </nav>}
  </>
}

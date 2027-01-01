import type { ReactNode } from 'react'
import { SupplierCard } from '@/components/public/supplier-card'
import { Button } from '@/components/ui/button'
import type { SupplierPage } from '@/lib/public/discovery'
export function SupplierResults({ result, date, empty, onPage }: { result: SupplierPage; date?: string; empty: ReactNode; onPage: (page: number) => void }) {
  if (!result.data.length) return empty
  return <>
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{result.data.map(supplier => <SupplierCard key={supplier.slug} supplier={supplier} level={3} date={date} />)}</div>
    {result.meta.last_page > 1 && <nav aria-label="Supplier result pages" className="mt-10 flex items-center justify-between gap-4">
      <Button type="button" variant="outline" disabled={result.meta.current_page <= 1} onClick={() => onPage(result.meta.current_page - 1)} className="h-11">Previous</Button>
      <p className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page} · {result.meta.total} suppliers</p>
      <Button type="button" variant="outline" disabled={result.meta.current_page >= result.meta.last_page} onClick={() => onPage(result.meta.current_page + 1)} className="h-11">Next</Button>
    </nav>}
  </>
}

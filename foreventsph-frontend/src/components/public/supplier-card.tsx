import { Link } from 'react-router'
import type { PublicSupplier } from '@/lib/public/discovery'
function price(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return null
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(Number(value))
}
export function SupplierCard({ supplier }: { supplier: PublicSupplier }) {
  const category = supplier.categories[0]?.name
  const location = supplier.base_location?.name ?? supplier.service_areas[0]?.name
  return <Link to={`/suppliers/${supplier.slug}`} className="group block rounded-xl focus-visible:outline-offset-4">
    <div className="aspect-[4/3] overflow-hidden rounded-lg bg-muted">
      {supplier.cover_url || supplier.logo_url ? <img src={supplier.cover_url ?? supplier.logo_url ?? ''} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]" /> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Portfolio coming soon</div>}
    </div>
    <div className="pt-3">
      <div className="flex items-start justify-between gap-3"><h2 className="truncate text-lg font-semibold">{supplier.name}</h2>{supplier.verification_status === 'verified' && <span className="shrink-0 text-xs font-medium text-success">✓ Verified</span>}</div>
      <p className="mt-1 text-sm text-muted-foreground">{[category, location].filter(Boolean).join(' · ') || 'Event supplier'}</p>
      {price(supplier.min_package_price) && <p className="mt-2 text-sm font-medium">From {price(supplier.min_package_price)}</p>}
    </div>
  </Link>
}

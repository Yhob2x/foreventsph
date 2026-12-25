import { Link } from '@inertiajs/react'
import { BadgeCheckIcon, MapPinIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { startingPrice } from '@/components/planner/plan-text'
import { FadeImage } from '@/components/public/fade-image'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import type { PublicSupplier } from '@/lib/public/discovery'

/** A supplier inside a plan: logo, name, town, price and a strip of their work, with what the plan says about them below. */
export function SupplierLine({ supplier, photos = true, featured = false, children }: { supplier: PublicSupplier; photos?: boolean; /** A paid place. */ featured?: boolean; children?: ReactNode }) {
  const profile = `/suppliers/${supplier.slug}${featured ? '?ref=featured' : ''}`
  const town = supplier.base_location?.name ?? supplier.service_areas[0]?.name
  return (
    <div className="min-w-0">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground font-bold text-white">
          {supplier.logo_url ? <img src={supplier.logo_url} alt="" className="size-full object-cover" /> : supplier.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <Link href={profile} className="-my-2.5 inline-flex min-h-11 items-center text-base font-semibold break-words underline-offset-4 hover:underline">{supplier.name}</Link>
          <p className="flex flex-wrap gap-x-3 text-muted-foreground">{town && <span className="inline-flex items-center gap-1"><MapPinIcon aria-hidden="true" className="size-4 shrink-0" />{town}</span>}<span>{startingPrice(supplier)}</span></p>
          {supplier.verification_status === 'verified' && <p className="inline-flex items-center gap-1 font-medium text-success"><BadgeCheckIcon aria-hidden="true" className="size-4" /> Verified business</p>}
        </div>
      </div>
      {photos && supplier.preview_photos.length > 0 && (
        <Link href={profile} tabIndex={-1} aria-hidden="true" className="mt-3 grid h-24 auto-cols-fr grid-flow-col gap-0.5 overflow-hidden rounded-lg">
          {supplier.preview_photos.slice(0, 4).map((photo) => <FadeImage key={photo.url} src={photo.url} srcSet={photo.srcset ?? undefined} sizes={IMAGE_SIZES.strip} alt="" loading="lazy" decoding="async" className="size-full object-cover" />)}
        </Link>
      )}
      {children}
    </div>
  )
}

import { Link } from '@inertiajs/react'
import { BadgeCheckIcon, CheckIcon, MapPinIcon, UsersIcon } from 'dafyn'
import { EventIcon, PlanCover } from '@/components/event-plans/plan-cover'
import { guestRange } from '@/lib/format/count'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { packagePrice } from '@/lib/format/price'
import { fullPackageUrl, type FullPackage } from '@/lib/public/full-packages'

const SHOWN = 3

/** One full event package. The title's link covers the whole card. */
export function FullPackageCard({ item }: { item: FullPackage }) {
  const guests = guestRange(item.min_guests, item.max_guests)
  return (
    <article className="group relative flex h-full min-w-0 flex-col rounded-xl has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-ring">
      <PlanCover photo={{ id: item.id, caption: null, supplier: item.supplier, ...item.cover }} eventType={item.event_type.slug} alt={item.cover.alt_text ?? ''} sizes={IMAGE_SIZES.grid} className="aspect-[4/3] rounded-xl" />
      <h3 className="mt-3 line-clamp-2 text-lg font-semibold break-words">
        <Link href={fullPackageUrl(item)} className="outline-none group-hover:underline after:absolute after:inset-0">{item.name}</Link>
      </h3>
      <p className="text-lg font-semibold text-brand-strong">{packagePrice(item)}</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm"><span className="min-w-0 truncate">By {item.supplier.name}</span><BadgeCheckIcon aria-hidden="true" className="size-4 shrink-0 text-brand" /><span className="sr-only">Verified</span></p>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <li className="inline-flex items-center gap-1.5"><EventIcon type={item.event_type.slug} className="size-4 shrink-0" />{item.event_type.name}</li>
        {item.supplier.town && <li className="inline-flex items-center gap-1.5"><MapPinIcon aria-hidden="true" className="size-4 shrink-0" />{item.supplier.town}</li>}
        {guests && <li className="inline-flex items-center gap-1.5"><UsersIcon aria-hidden="true" className="size-4 shrink-0" />{guests}</li>}
      </ul>
      {item.inclusions.length > 0 && (
        <ul className="mt-2 grid gap-1 text-sm">
          {item.inclusions.slice(0, SHOWN).map((text, i) => <li key={i} className="flex gap-1.5"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" /><span className="min-w-0 truncate">{text}</span></li>)}
          {item.inclusions.length > SHOWN && <li className="pl-5.5 text-muted-foreground">and {item.inclusions.length - SHOWN} more</li>}
        </ul>
      )}
      {item.team.length > 0 && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">Event in the photo made with {item.team.map((one) => one.name).join(', ')}</p>}
    </article>
  )
}

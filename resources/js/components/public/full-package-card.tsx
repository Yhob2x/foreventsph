import { Link } from '@inertiajs/react'
import { ArrowRightIcon, BadgeCheckIcon, CheckIcon, MapPinIcon, UsersIcon } from 'dafyn'
import { EventIcon, PlanCover } from '@/components/event-plans/plan-cover'
import { guestRange } from '@/lib/format/count'
import { packagePrice } from '@/lib/format/price'
import { fullPackageUrl, type FullPackage } from '@/lib/public/full-packages'
import { cn } from '@/lib/utils'

const SHOWN = 3

/** One full event package. The title's link covers the whole card. `wide` puts the photo beside the text, for a list of one. */
export function FullPackageCard({ item, wide = false }: { item: FullPackage; wide?: boolean }) {
  const guests = guestRange(item.min_guests, item.max_guests)
  const shown = wide ? 6 : SHOWN
  return (
    <article className={cn('group relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-background transition-shadow duration-200 hover:shadow-md has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-ring', wide && 'md:grid md:grid-cols-2')}>
      <div className="relative">
        <PlanCover photo={{ id: item.id, caption: null, supplier: item.supplier, ...item.cover }} eventType={item.event_type.slug} alt={item.cover.alt_text ?? ''}
          sizes={wide ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw'} className={cn('aspect-[4/3]', wide && 'md:h-full md:min-h-80')} />
        <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1 text-sm font-semibold"><EventIcon type={item.event_type.slug} className="size-4 shrink-0 text-brand-strong" />{item.event_type.name}</span>
      </div>
      <div className={cn('flex flex-1 flex-col p-4', wide && 'md:p-6')}>
        <h3 className={cn('line-clamp-2 text-lg leading-snug font-semibold break-words', wide && 'md:text-2xl')}>
          <Link href={fullPackageUrl(item)} className="outline-none group-hover:underline after:absolute after:inset-0">{item.name}</Link>
        </h3>
        <p className={cn('mt-1 text-lg font-semibold text-brand-strong', wide && 'md:text-xl')}>{packagePrice(item)}</p>
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-subtle text-xs font-semibold text-brand-strong">
            {item.supplier.logo_url ? <img src={item.supplier.logo_url} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : item.supplier.name.charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 truncate font-medium">By {item.supplier.name}</span><BadgeCheckIcon aria-hidden="true" className="size-4 shrink-0 text-brand" /><span className="sr-only">Verified</span>
        </div>
        {(item.supplier.town || guests) && (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {item.supplier.town && <li className="inline-flex items-center gap-1.5"><MapPinIcon aria-hidden="true" className="size-4 shrink-0" />{item.supplier.town}</li>}
            {guests && <li className="inline-flex items-center gap-1.5"><UsersIcon aria-hidden="true" className="size-4 shrink-0" />{guests}</li>}
          </ul>
        )}
        {item.inclusions.length > 0 && (
          <ul className={cn('mt-4 grid gap-1.5 text-sm', wide && 'gap-x-6 lg:grid-cols-2')}>
            {item.inclusions.slice(0, shown).map((text, i) => <li key={i} className="flex gap-2"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" /><span className="min-w-0 truncate">{text}</span></li>)}
            {item.inclusions.length > shown && <li className="pl-6 text-muted-foreground">and {item.inclusions.length - shown} more</li>}
          </ul>
        )}
        {item.team.length > 0 && <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">Event in the photo made with {item.team.map((one) => one.name).join(', ')}</p>}
        {/* Looks only: the title is the link, and it covers the card. */}
        <div className="mt-auto pt-4"><p aria-hidden="true" className="flex items-center gap-1 border-t border-border pt-3 text-sm font-semibold text-brand-strong">View package<ArrowRightIcon className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" /></p></div>
      </div>
    </article>
  )
}

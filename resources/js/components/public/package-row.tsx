import { Link } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import { Button } from '@/components/ui/button'
import { guestRange } from '@/lib/format/count'
import { packagePrice, perHead } from '@/lib/format/price'
import type { PublicSupplier } from '@/lib/public/discovery'

export type PublicPackage = PublicSupplier['packages'][number]
type Photo = { id?: string; image_url: string | null; srcset?: string | null; alt_text?: string | null }
type TeamMember = { id: string; name: string; slug: string; role: string | null }

type Spec = { label: string; value: string; unit: string | null }
/** Service and package specs as stated by the supplier (WP-2.13); display only. */
export function SpecList({ specs }: { specs: Spec[] }) {
  if (specs.length === 0) return null
  return (
    <dl className="mt-3 grid gap-1 text-sm">
      {specs.map((spec) => (
        <div key={spec.label} className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{spec.label}:</dt>
          <dd className="min-w-0 break-words">{spec.unit ? `${spec.value} ${spec.unit}` : spec.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One package or service row: name, price and details on the left, Send inquiry on the right. */
export function OfferRow({ id, name, price, onInquire, children }: { id?: string; name: string; price: ReactNode; onInquire?: () => void; children?: ReactNode }) {
  return (
    <li id={id} className="flex scroll-mt-4 flex-col gap-3 py-5 sm:flex-row sm:items-start sm:gap-6">
      <div className="min-w-0 flex-1">
        <h4 className="text-base font-semibold break-words">{name}</h4>
        <p className="mt-0.5 text-sm font-semibold text-brand-strong">{price}</p>
        {children}
      </div>
      {onInquire && (
        <Button variant="outline" className="shrink-0" aria-label={`Send inquiry about ${name}`} onClick={onInquire}>Send inquiry</Button>
      )}
    </li>
  )
}

/** A package for a whole event (WP-8.2): photos of such an event, and the suppliers credited for it. */
function WholeEvent({ event, organizer, photos, team }: { event: string; organizer: string; photos: Photo[]; team: TeamMember[] }) {
  return (
    <div className="mt-4 rounded-lg bg-muted p-4 text-sm">
      <p className="font-semibold">Covers the whole event: {event}</p>
      <p className="mt-1 text-muted-foreground">{organizer} is in charge of all suppliers. Ask who will do your event.</p>
      {photos.length > 0 && <ul className="mt-3 grid grid-cols-4 gap-1.5">{photos.map((photo) => <li key={photo.id}><FadeImage src={photo.image_url!} srcSet={photo.srcset ?? undefined} sizes="150px" alt={photo.alt_text ?? ''} loading="lazy" decoding="async" className="aspect-square w-full rounded object-cover" /></li>)}</ul>}
      {team.length > 0 && <>
        <h5 className="mt-3 font-semibold">Suppliers who made the event in these photos</h5>
        <ul className="mt-1 flex flex-wrap gap-x-4">{team.map((one) => <li key={one.id}><Link href={`/suppliers/${one.slug}`} className="inline-flex min-h-11 items-center gap-1 sm:min-h-8"><span className="font-semibold text-brand-strong underline">{one.name}</span>{one.role && <span className="text-muted-foreground">{one.role}</span>}</Link></li>)}</ul>
      </>}
    </div>
  )
}

/** A package as customers see it: on the public profile, and in the supplier's preview before saving (WP-9.17). */
export function PackageRow({ id, pkg, presentation, organizer, photos, team, onInquire }: {
  id?: string
  pkg: PublicPackage
  presentation: string | undefined
  organizer: string
  photos: Photo[]
  team: TeamMember[]
  onInquire?: () => void
}) {
  const { exclusions, extra_charges, duration, turnaround, areas, terms } = pkg.details
  const facts = [['Duration', duration], ['Delivery or completion', turnaround], ['Service locations', areas], ['Additional charges', extra_charges]] as const
  return (
    // Without a basis of its own, a menu reads "per head" only when the linked service is priced per head (never assumed).
    <OfferRow id={id} name={pkg.name} price={<>{packagePrice(pkg)}{perHead(presentation, pkg)}</>} onInquire={onInquire}>
      {guestRange(pkg.min_guests, pkg.max_guests) && <p className="mt-1 text-sm text-muted-foreground">{guestRange(pkg.min_guests, pkg.max_guests)}</p>}
      {pkg.description && <p className="mt-2 text-sm break-words whitespace-pre-line text-muted-foreground">{pkg.description}</p>}
      {pkg.inclusions.length > 0 && (presentation === 'menu' ? (
        <div className="mt-3">
          <h5 className="text-sm font-semibold">Menu and inclusions</h5>
          <ul aria-label={`${pkg.name} menu`} className="mt-1 divide-y divide-border border-y border-border text-sm">
            {pkg.inclusions.map((dish, i) => <li key={i} className="py-1.5 break-words">{dish}</li>)}
          </ul>
        </div>
      ) : (
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-muted-foreground">
          {pkg.inclusions.map((v, i) => <li key={i} className="break-words">{v}</li>)}
        </ul>
      ))}
      {exclusions.length > 0 && (
        <div className="mt-3 text-sm">
          <h5 className="font-semibold">Not included</h5>
          <ul className="mt-1 list-inside list-disc space-y-1 text-muted-foreground">{exclusions.map((v, i) => <li key={i} className="break-words">{v}</li>)}</ul>
        </div>
      )}
      <SpecList specs={[...pkg.specs, ...facts.flatMap(([label, value]) => (value ? [{ label, value, unit: null }] : []))]} />
      {terms && (
        <div className="mt-3 text-sm">
          <h5 className="font-semibold">Terms and conditions</h5>
          <p className="mt-1 break-words whitespace-pre-line text-muted-foreground">{terms}</p>
        </div>
      )}
      {pkg.full_event && <WholeEvent event={pkg.full_event} organizer={organizer} photos={photos} team={team} />}
    </OfferRow>
  )
}

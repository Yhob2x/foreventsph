import { CheckIcon, TagIcon, UsersIcon } from 'dafyn'
import { FadeImage } from '@/components/public/fade-image'
import { Button } from '@/components/ui/button'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { packagePrice, perHead, servicePrice } from '@/lib/format/price'
import type { PublicSupplier } from '@/lib/public/discovery'

type Service = PublicSupplier['services'][number]
type Package = PublicSupplier['packages'][number]
/** Opens the inquiry form with this service or package chosen; undefined when the supplier has no Messenger. */
type Ask = ((name: string) => void) | undefined

/** Service and package specs as stated by the supplier (WP-2.13); display only. */
function SpecList({ specs }: { specs: Service['specs'] }) {
  if (specs.length === 0) return null
  return (
    <dl className="mt-3 grid gap-1 text-sm">
      {specs.map((spec) => (
        <div key={spec.label} className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{spec.label}:</dt>
          <dd>{spec.unit ? `${spec.value} ${spec.unit}` : spec.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The guest range the supplier entered for a package; null when they gave none. */
function guestRange(min?: number | null, max?: number | null): string | null {
  const n = (value: number) => value.toLocaleString('en-PH')
  if (min && max) return min === max ? `For ${n(min)} guests` : `For ${n(min)} to ${n(max)} guests`
  if (max) return `For up to ${n(max)} guests`
  return min ? `For at least ${n(min)} guests` : null
}

function AskButton({ kind, name, onAsk }: { kind: 'package' | 'service' | 'item'; name: string; onAsk: Ask }) {
  if (!onAsk) return null
  return (
    <Button type="button" variant="outline" className="h-11" onClick={() => onAsk(name)}>
      Ask about this {kind}<span className="sr-only">: {name}</span>
    </Button>
  )
}

function PackageCard({ pkg, presentation, onAsk, as: Name }: { pkg: Package; presentation: string; onAsk: Ask; as: 'h3' | 'h4' }) {
  const guests = guestRange(pkg.min_guests, pkg.max_guests)
  return (
    <article className="flex flex-col rounded-lg border border-border p-5 only:md:col-span-2 sm:p-6">
      <Name className="text-xl font-semibold break-words">{pkg.name}</Name>
      {/* Menus read "per head" only when the linked service is priced per head (never assumed). */}
      <p className="mt-1 text-lg font-semibold">{packagePrice(pkg)}{perHead(presentation, pkg)}</p>
      {guests && <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><UsersIcon aria-hidden="true" className="size-4 shrink-0" /><span>{guests}</span></p>}
      {pkg.description && <p className="mt-3 max-w-prose text-sm whitespace-pre-line text-muted-foreground">{pkg.description}</p>}
      {pkg.inclusions.length > 0 && (presentation === 'menu' ? (
        <div className="mt-4">
          <p className="text-sm font-semibold">Menu and inclusions</p>
          <ul aria-label={`${pkg.name} menu`} className="mt-1 divide-y divide-border border-y border-border text-sm">
            {pkg.inclusions.map((dish, i) => <li key={i} className="py-1.5">{dish}</li>)}
          </ul>
        </div>
      ) : (
        <ul aria-label={`${pkg.name} inclusions`} className="mt-4 grid gap-1.5 text-sm">
          {pkg.inclusions.map((text, i) => (
            <li key={i} className="flex gap-2"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" /><span className="min-w-0 break-words">{text}</span></li>
          ))}
        </ul>
      ))}
      <SpecList specs={pkg.specs} />
      {onAsk && <div className="mt-auto pt-5"><AskButton kind="package" name={pkg.name} onAsk={onAsk} /></div>}
    </article>
  )
}

/** Rentals, sounds and lights: a picture grid of what can be hired (§7). */
function Catalog({ services, onAsk }: { services: Service[]; onAsk: Ask }) {
  const pictures = services.some((service) => service.cover)
  return (
    <ul aria-label="Catalog" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {services.map((service, i) => (
        <li key={i} className="flex flex-col overflow-hidden rounded-lg border border-border">
          {/* Empty picture boxes say nothing, so they only keep cards level beside ones with a photo. */}
          {pictures && (
            <div className="aspect-[4/3] bg-muted">
              {service.cover ? (
                <FadeImage src={service.cover.url} srcSet={service.cover.srcset ?? undefined} sizes={IMAGE_SIZES.work} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
              ) : (
                <span className="flex h-full items-center justify-center text-muted-foreground"><TagIcon aria-hidden="true" className="size-8" /></span>
              )}
            </div>
          )}
          <div className="flex flex-1 flex-col p-4">
            <h3 className="font-semibold break-words">{service.name}</h3>
            <p className="mt-1 text-sm font-semibold">{servicePrice(service)}</p>
            {service.description && <p className="mt-2 text-sm text-muted-foreground">{service.description}</p>}
            <SpecList specs={service.specs} />
            {onAsk && <div className="mt-auto pt-4"><AskButton kind="item" name={service.name} onAsk={onAsk} /></div>}
          </div>
        </li>
      ))}
    </ul>
  )
}

function ServiceList({ services, onAsk, as: Name }: { services: Service[]; onAsk: Ask; as: 'h3' | 'h4' }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {services.map((service, i) => (
        <li key={i} className="flex flex-col gap-4 py-5 sm:flex-row">
          {service.cover && (
            <span className="block aspect-[4/3] shrink-0 self-start overflow-hidden rounded bg-muted max-sm:w-full sm:w-44">
              <FadeImage src={service.cover.url} srcSet={service.cover.srcset ?? undefined} sizes={IMAGE_SIZES.work} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <Name className="text-lg font-semibold break-words">{service.name}</Name>
            <p className="font-semibold">{servicePrice(service)}</p>
            {service.description && <p className="mt-1.5 max-w-prose text-sm whitespace-pre-line text-muted-foreground">{service.description}</p>}
            <SpecList specs={service.specs} />
          </div>
          <div className="sm:self-center"><AskButton kind="service" name={service.name} onAsk={onAsk} /></div>
        </li>
      ))}
    </ul>
  )
}

export function OffersSection({ supplier, onAsk }: { supplier: PublicSupplier; onAsk: Ask }) {
  const { services, packages, presentation } = supplier
  const catalog = presentation === 'catalog' && services.length > 0
  // With only packages or only services, the section heading already names them.
  const both = packages.length > 0 && services.length > 0
  const name = both ? 'h4' : 'h3'
  return (
    <div className="grid gap-8">
      {catalog && <Catalog services={services} onAsk={onAsk} />}
      {packages.length > 0 && (
        <div>
          {both && <h3 className="mb-4 text-lg font-semibold">Packages</h3>}
          <div className="grid gap-4 md:grid-cols-2">
            {packages.map((pkg, i) => <PackageCard key={i} as={name} pkg={pkg} presentation={presentation} onAsk={onAsk} />)}
          </div>
        </div>
      )}
      {!catalog && services.length > 0 && (
        <div>
          {both && <h3 className="mb-4 text-lg font-semibold">Services</h3>}
          <ServiceList as={name} services={services} onAsk={onAsk} />
        </div>
      )}
      <p className="text-sm text-muted-foreground">Final price depends on your event details.</p>
    </div>
  )
}

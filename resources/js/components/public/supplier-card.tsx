import { useQuery } from '@tanstack/react-query'
import { LoaderIcon, MapPinIcon } from 'dafyn'
import { useState } from 'react'
import { Link } from '@inertiajs/react'
import { BadgeIcon } from '@/components/public/badge-chip'
import { SupplierInquiryDialog } from '@/components/public/on-demand'
import { FadeImage } from '@/components/public/fade-image'
import { useMe } from '@/hooks/use-me'
import { cn } from '@/lib/utils'
import { compactCount } from '@/lib/format/count'
import { AvailabilityBadge } from '@/components/availability-badge'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { peso } from '@/lib/format/price'
import { discoveryKeys, getSupplier, type PublicSupplier } from '@/lib/public/discovery'

const button = 'flex h-11 w-full items-center justify-center rounded-full border border-border text-sm font-semibold transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/**
 * Supplier card, Behance "People" pattern (WP-2.3): four of their photos, a large round logo, name,
 * town, badges, real totals (each hidden at 0; display only, never ranking) and a Message button that
 * opens the inquiry form in place. Without Messenger, and on your own business, the button opens the profile instead.
 * `level` is the name's heading level, one below the heading above the cards. `place`: the paid place it
 * is shown in, so the profile view it brings is counted for that place and left out of the rankings. `date`: the
 * event date the list was searched for; the message form starts with it (WP-9.50).
 */
export function SupplierCard({ supplier, level = 2, place, date }: { supplier: PublicSupplier; level?: 2 | 3 | 4; place?: string; date?: string }) {
  const Heading = `h${level}` as const
  // The API refuses an inquiry to your own business.
  const own = useMe().data?.suppliers.some((s) => s.slug === supplier.slug) ?? false
  const [messageOpen, setMessageOpen] = useState(false)
  // The list payload has no services or packages; the form gets the full profile when opened.
  const full = useQuery({ queryKey: discoveryKeys.detail(supplier.slug), queryFn: () => getSupplier(supplier.slug), enabled: messageOpen })
  const query = new URLSearchParams({ ...(place && { ref: 'featured', place }), ...(date && { date }) }).toString()
  const profile = `/suppliers/${supplier.slug}${query && `?${query}`}`
  // A second click after a failed load tries again.
  const openMessage = () => {
    if (messageOpen && full.isError) void full.refetch()
    setMessageOpen(true)
  }
  const category = supplier.categories[0]?.name
  // Main category plus at most one highlight, so cards stay comparable (WP-2.12, §7).
  const categoryLine = [category, supplier.highlights?.[0]].filter(Boolean).join(' · ')
  // "New on foreventsPh" stays on the profile: on a list it repeats on nearly every card (WP-9.21).
  const others = (supplier.badges ?? []).filter((badge) => badge.key !== 'verified' && badge.key !== 'newcomer')
  const verified = supplier.verification_status === 'verified'
    ? [{ key: 'verified', label: 'Verified', description: supplier.badges?.find((badge) => badge.key === 'verified')?.description ?? '' }]
    : []
  const badges = [...verified, ...others].slice(0, 2)
  const location = supplier.base_location?.name ?? supplier.service_areas[0]?.name
  const price = peso(supplier.min_package_price)
  const photos = supplier.preview_photos.slice(0, 4)
  const stats = [
    [supplier.appreciations, supplier.appreciations === 1 ? 'Appreciation' : 'Appreciations'],
    [supplier.saves, supplier.saves === 1 ? 'Save' : 'Saves'],
    [supplier.views, supplier.views === 1 ? 'Photo view' : 'Photo views'],
  ].filter(([n]) => (n as number) > 0) as [number, string][]

  return (
    <article className="flex flex-col rounded-xl border border-border bg-white p-1.5 pb-4 transition-colors duration-150 hover:border-foreground/30">
      <Link href={profile} tabIndex={-1} aria-hidden="true" className="grid h-24 auto-cols-fr grid-flow-col gap-0.5 overflow-hidden rounded-lg">
        {photos.map((photo) => <FadeImage key={photo.url} src={photo.url} srcSet={photo.srcset ?? undefined} sizes={photos.length > 2 ? IMAGE_SIZES.strip : IMAGE_SIZES.profile} alt="" loading="lazy" decoding="async" className="size-full object-cover" />)}
        {photos.length === 0 && <span data-slot="empty-photo" className="bg-muted" />}
      </Link>
      <div className="-mt-10 flex justify-center">
        <span aria-hidden="true" className="flex size-20 items-center justify-center overflow-hidden rounded-full bg-foreground text-2xl font-bold text-white ring-4 ring-white">
          {supplier.logo_url ? <img src={supplier.logo_url} alt="" className="size-full object-cover" /> : supplier.name.charAt(0).toUpperCase()}
        </span>
      </div>
      <Heading className="mt-3 px-3 text-center text-lg font-semibold">
        {/* 44px high for a finger, in the room of one line. */}
        <Link href={profile} className="-my-2 flex min-h-11 items-center justify-center hover:underline"><span className="truncate">{supplier.name}</span></Link>
      </Heading>
      {location && (
        <p className="mt-0.5 flex items-center justify-center gap-1 px-3 text-sm text-muted-foreground">
          <MapPinIcon aria-hidden="true" className="size-4 shrink-0" /><span className="truncate">{location}</span>
        </p>
      )}
      {supplier.availability && <AvailabilityBadge status={supplier.availability} className="mx-auto mt-3" />}
      <div className="mt-3 flex min-h-7 flex-wrap justify-center gap-1.5 px-3">
        {categoryLine && <span className="inline-flex h-6 max-w-full items-center truncate rounded-full border border-border px-2.5 text-xs font-semibold text-brand-strong">{categoryLine}</span>}
        {/* At most two badges on a card (D-2 clutter limit): Verified, then the first other one; its rule shows on hover. */}
        {badges.map((badge) => (
          <span key={badge.key} title={badge.description || undefined} className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2.5 text-xs font-medium text-foreground">
            <BadgeIcon badgeKey={badge.key} />{badge.label}{badge.description && <span className="sr-only">: {badge.description}</span>}
          </span>
        ))}
      </div>
      {price && <p className="mt-3 px-3 text-center text-sm">Packages from <span className="font-semibold">{price}</span>{supplier.min_package_price_basis && ` ${supplier.min_package_price_basis}`}</p>}
      {stats.length > 0 && <dl className="mt-4 flex justify-center divide-x divide-border px-3">
        {stats.map(([n, label]) => (
          <div key={label} className="flex flex-col-reverse items-center px-4 text-center">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold">{compactCount(n)}</dd>
          </div>
        ))}
      </dl>}
      <div className="mt-auto px-3 pt-4">
        {supplier.contact.messenger_url && !own
          ? (
            <div className="grid grid-cols-2 gap-2">
            <Link href={profile} aria-label={`View profile of ${supplier.name}`} className={button}>View profile</Link>
            <button type="button" aria-label={`Message ${supplier.name}`} className={cn(button, 'border-brand text-brand-strong')} aria-busy={messageOpen && full.isFetching} onClick={openMessage}>
              {/* Visible busy state while the full profile loads (UX_UI_AUDIT G-10). */}
              {messageOpen && full.isFetching ? <><LoaderIcon aria-hidden="true" className="mr-2 size-4 animate-spin motion-reduce:animate-none" />Opening…</> : 'Message'}
            </button>
            </div>
          )
          : <Link href={profile} className={button}>View {supplier.name}</Link>}
        {messageOpen && full.isError && !full.isFetching && (
          <p role="alert" className="mt-2 text-center text-sm text-destructive">Couldn't open the message form. Try again, or open the profile.</p>
        )}
      </div>
      {messageOpen && full.data && <SupplierInquiryDialog supplier={full.data} date={date} onClose={() => setMessageOpen(false)} />}
    </article>
  )
}

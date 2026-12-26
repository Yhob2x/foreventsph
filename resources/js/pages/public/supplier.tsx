import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlbumIcon, BadgeCheckIcon, CalendarHeartIcon, ChevronRightIcon, ClockIcon, EyeIcon, FlagIcon, GlobeIcon, MapIcon, MapPinIcon, NavigationArrowIcon, PlayIcon, ShareIcon, TagIcon, ThumbsUpIcon, UsersIcon } from 'dafyn'
import { Link } from '@inertiajs/react'
import { Tabs } from 'radix-ui'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from '@/hooks/use-search-params'
import { AddToPlanButton } from '@/components/planner/add-to-plan-button'
import { InfoRow, ProfileLayout } from '@/components/profile/profile-layout'
import { CollaboratorsPopover } from '@/components/public/collaborators-popover'
import { BadgeChip } from '@/components/public/badge-chip'
import { Count } from '@/components/public/feed-card'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonProfile } from '@/components/skeletons'
import { tabBarClass, tabClass } from '@/components/profile/tab-class'
import { PageLoadError } from '@/components/public/page-load-error'
import { PhotoViewer, SupplierInquiryDialog } from '@/components/public/on-demand'
import type { ViewerPhoto } from '@/components/public/photo-viewer'
import { ReportDialog } from '@/components/public/report-dialog'
import { SAVE_FAILED, SaveButton } from '@/components/public/save-button'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFavorites } from '@/hooks/use-favorites'
import { useMe } from '@/hooks/use-me'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { formatDate } from '@/lib/admin/format'
import { compactCount, guestRange } from '@/lib/format/count'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { PRICE_ON_REQUEST, packagePrice, perHead, peso, servicePrice } from '@/lib/format/price'
import { setAppreciated, takePendingAppreciation } from '@/lib/public/appreciations'
import { discoveryKeys, getSupplier, type PublicSupplier } from '@/lib/public/discovery'
import { ShareCardDialog } from '@/components/supplier/share-card-dialog'
import { shareLink, supplierShareUrl } from '@/lib/public/share'
import { toast } from '@/lib/toast'
import { recordProfileView } from '@/lib/public/supplier-activity'
import { isShareRef, recordShareVisit } from '@/lib/public/share-visits'
import { MoreFromRankingStrip, type MoreFromRanking } from '@/components/public/more-from-ranking'
import { mailto } from '@/lib/utils'

type Tab = 'work' | 'about'
const TABS: { key: Tab; label: string }[] = [
  { key: 'work', label: 'Work' },
  { key: 'about', label: 'About' },
]
/** Menu and catalog suppliers name their offer for what it is (WP-2.12, §7). */
const OFFERS_LABEL: Record<string, string> = { menu: 'Menus & packages', catalog: 'Catalog' }
/** Packages listed in the side column's Pricing box; the dialog shows them all. */
const PRICING_ROWS = 4

type Spec = { label: string; value: string; unit: string | null }
/** Service and package specs as stated by the supplier (WP-2.13); display only. */
function SpecList({ specs }: { specs: Spec[] }) {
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

/** Phones: three small tiles in one row, so the work starts on the first screen. From lg: full-width pills in the side column. */
const ACTION = 'max-lg:h-16 max-lg:min-w-0 max-lg:flex-1 max-lg:flex-col max-lg:gap-1 max-lg:rounded-lg max-lg:px-1 max-lg:text-xs lg:w-full'
const saveFailed = (note: string) => { if (note) toast(note, { tone: 'error' }) }

const monthLabel = (month: string | null) => month ? new Date(`${month}-01T00:00:00`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : null

/** One package or service row: name, price and details on the left, Send inquiry on the right. */
function OfferRow({ id, name, price, onInquire, children }: { id?: string; name: string; price: ReactNode; onInquire?: () => void; children?: ReactNode }) {
  return (
    <li id={id} className="flex scroll-mt-4 flex-col gap-3 py-5 sm:flex-row sm:items-start sm:gap-6">
      <div className="min-w-0 flex-1">
        <h4 className="text-base font-semibold">{name}</h4>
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
function WholeEvent({ supplier, pkg }: { supplier: PublicSupplier; pkg: PublicSupplier['packages'][number] }) {
  const photos = supplier.portfolio.filter((item) => pkg.album && item.album?.id === pkg.album && item.image_url).slice(0, 4)
  const team = supplier.albums.find((album) => album.id === pkg.album)?.collaborators ?? []
  return (
    <div className="mt-4 rounded-lg bg-muted p-4 text-sm">
      <p className="font-semibold">Covers the whole event: {pkg.full_event}</p>
      <p className="mt-1 text-muted-foreground">{supplier.name} is in charge of all suppliers. Ask who will do your event.</p>
      {photos.length > 0 && <ul className="mt-3 grid grid-cols-4 gap-1.5">{photos.map((photo) => <li key={photo.id}><FadeImage src={photo.image_url!} srcSet={photo.srcset ?? undefined} sizes="150px" alt={photo.alt_text ?? ''} loading="lazy" decoding="async" className="aspect-square w-full rounded object-cover" /></li>)}</ul>}
      {team.length > 0 && <>
        <h5 className="mt-3 font-semibold">Suppliers who made the event in these photos</h5>
        <ul className="mt-1 flex flex-wrap gap-x-4">{team.map((one) => <li key={one.id}><Link href={`/suppliers/${one.slug}`} className="inline-flex min-h-11 items-center gap-1 sm:min-h-8"><span className="font-semibold text-brand-strong underline">{one.name}</span>{one.role && <span className="text-muted-foreground">{one.role}</span>}</Link></li>)}</ul>
      </>}
    </div>
  )
}

/**
 * Packages and services in a dialog from the side column (owner 2026-12-24): one column, the same row for both,
 * each with Send inquiry, which opens the inquiry form with that offer chosen.
 */
function OffersDialog({ supplier, focus, onClose, onMessage }: { supplier: PublicSupplier; focus: number | null; onClose: () => void; onMessage?: (interest: string, opener: HTMLElement | null) => void }) {
  // This dialog closes when the form opens, so the form gets the button to return focus to.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const presentation = supplier.presentation
  const inquire = (name: string) => onMessage && (() => onMessage(name, opener))
  useEffect(() => {
    if (focus !== null) document.getElementById(`package-${focus}`)?.scrollIntoView({ block: 'start' })
  }, [focus])
  const packageRow = (pkg: PublicSupplier['packages'][number], index: number) => (
    // Menus read "per head" only when the linked service is priced per head (never assumed).
    <OfferRow key={index} id={`package-${index}`} name={pkg.name} price={<>{packagePrice(pkg)}{perHead(presentation, pkg)}</>} onInquire={inquire(`package:${pkg.name}`)}>
      {guestRange(pkg.min_guests, pkg.max_guests) && <p className="mt-1 text-sm text-muted-foreground">{guestRange(pkg.min_guests, pkg.max_guests)}</p>}
      {pkg.description && <p className="mt-2 text-sm text-muted-foreground">{pkg.description}</p>}
      {pkg.inclusions.length > 0 && (presentation === 'menu' ? (
        <div className="mt-3">
          <h5 className="text-sm font-semibold">Menu and inclusions</h5>
          <ul aria-label={`${pkg.name} menu`} className="mt-1 divide-y divide-border border-y border-border text-sm">
            {pkg.inclusions.map((dish, i) => <li key={i} className="py-1.5">{dish}</li>)}
          </ul>
        </div>
      ) : (
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-muted-foreground">
          {pkg.inclusions.map((v, i) => <li key={i}>{v}</li>)}
        </ul>
      ))}
      <SpecList specs={pkg.specs} />
      {pkg.full_event && <WholeEvent supplier={supplier} pkg={pkg} />}
    </OfferRow>
  )
  // Outside the catalog, a package linked to a listed service shows under that service (owner 2026-12-24).
  const grouped = presentation !== 'catalog'
  const serviceNames = new Set(supplier.services.map((service) => service.name))
  const loosePackages = supplier.packages.map((pkg, index) => ({ pkg, index })).filter(({ pkg }) => !grouped || !pkg.service || !serviceNames.has(pkg.service))
  const packages = loosePackages.length > 0 && (
    <section>
      <h3 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Packages</h3>
      <ul className="divide-y divide-border">{loosePackages.map(({ pkg, index }) => packageRow(pkg, index))}</ul>
    </section>
  )
  const services = supplier.services.length > 0 && (presentation === 'catalog' ? (
    // Catalog presentation (§7): service cards with the linked album's cover, unit price and specs first.
    <section>
      <h3 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">Items</h3>
      <ul aria-label="Catalog" className="grid gap-4 sm:grid-cols-2">
        {supplier.services.map((service, i) => (
          <li key={i} className="flex flex-col overflow-hidden rounded-lg border border-border">
            {/* Empty picture boxes say nothing, so they only keep cards level beside ones with a photo. */}
            {supplier.services.some((s) => s.cover) && <div className="aspect-[4/3] bg-muted">
              {service.cover ? (
                <FadeImage src={service.cover.url} srcSet={service.cover.srcset ?? undefined} sizes="(min-width:640px) 320px, 100vw" alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full items-center justify-center text-muted-foreground"><TagIcon aria-hidden="true" className="size-8" /></span>
              )}
            </div>}
            <div className="flex flex-1 flex-col p-4">
              <h4 className="font-semibold">{service.name}</h4>
              <p className="mt-1 text-sm font-semibold">{servicePrice(service)}</p>
              {service.description && <p className="mt-2 text-sm text-muted-foreground">{service.description}</p>}
              <SpecList specs={service.specs} />
              {onMessage && (
                <div className="mt-auto pt-4">
                  <Button variant="outline" className="w-full" aria-label={`Send inquiry about ${service.name}`} onClick={() => onMessage(`service:${service.name}`, opener)}>Send inquiry</Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  ) : (
    <section>
      <h3 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Services</h3>
      <ul className="divide-y divide-border">
        {supplier.services.map((service, i) => {
          const own = supplier.packages.map((pkg, index) => ({ pkg, index })).filter(({ pkg }) => pkg.service === service.name)
          return (
            <li key={i} className="pb-2">
              <ul>
                <OfferRow name={service.name} price={servicePrice(service)} onInquire={inquire(`service:${service.name}`)}>
                  {service.description && <p className="mt-2 text-sm text-muted-foreground">{service.description}</p>}
                  <SpecList specs={service.specs} />
                </OfferRow>
              </ul>
              {own.length > 0 && (
                <div className="mb-3 ml-1 border-l-2 border-border pl-4 sm:ml-2">
                  <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{service.name} packages</h4>
                  <p className="mt-0.5 text-xs text-muted-foreground">Ready-made bundles of this service.</p>
                  <ul className="divide-y divide-border">{own.map(({ pkg, index }) => packageRow(pkg, index))}</ul>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  ))
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border p-5">
          <DialogTitle className="text-xl font-semibold">{OFFERS_LABEL[presentation] ?? 'Packages and services'}</DialogTitle>
          <DialogDescription>Prices as stated by {supplier.name}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 px-5 pt-4 pb-6">
          {presentation === 'catalog' ? <>{services}{packages}</> : <>{packages}{services}</>}
          {!packages && !services && <p className="py-6 text-center text-muted-foreground">No public packages listed.</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Public supplier profile, Behance profile layout (ADR-0005, UI_UX_GUIDELINES §9). */
export function SupplierPage({ slug, more }: { slug: string; more?: MoreFromRanking | null }) {
  const [params, setParams] = useSearchParams()
  // The server never sees the #photo-… fragment, so read it from the browser.
  const { hash } = window.location
  // The open viewer: an album's items, or the loose "More work" items (album null).
  const [viewer, setViewer] = useState<{ album: string | null; index: number } | null>(null)
  // ?inquire=1 (a collaborator's Contact link, WP-2.17) opens the inquiry form once the profile loads.
  const [inquiryOpen, setInquiryOpen] = useState(() => params.get('inquire') === '1')
  // The package a "Message about this package" button picked, so the inquiry form starts on it.
  const [offer, setOffer] = useState<{ interest: string; opener: HTMLElement | null }>()
  // Packages and services open in a dialog (owner 2026-12-24); old ?tab=services links still land on them.
  const [offers, setOffers] = useState<{ focus: number | null } | null>(() => params.get('tab') === 'services' ? { focus: null } : null)
  const [reportOpen, setReportOpen] = useState(false)
  const [cardOpen, setCardOpen] = useState(false)
  // A More Like This link opens another profile on this same page component: close the viewer.
  const [viewedSlug, setViewedSlug] = useState(slug)
  if (viewedSlug !== slug) {
    setViewedSlug(slug)
    setViewer(null)
  }
  const query = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug), enabled: !!slug })
  // Tabs live in the URL so a shared link opens the same tab (UI_UX_GUIDELINES §7).
  const presentation = query.data?.presentation ?? 'gallery'
  const photoLink = hash.startsWith('#photo-')
  const tab: Tab = params.get('tab') === 'about' ? 'about' : 'work'
  const setTab = (next: Tab) => setParams(next === 'work' ? {} : { tab: next }, { replace: true })
  usePublicSeo(
    query.data?.name ?? 'Supplier profile',
    query.data?.tagline ?? query.data?.description ?? 'View this event supplier profile, services, packages, and portfolio.',
  )

  // A feed card links to #photo-{id}: bring that photo (or the album holding it) into view once the profile has loaded.
  const scrolledTo = useRef('')
  useEffect(() => {
    if (!query.data || !photoLink || scrolledTo.current === hash) return
    scrolledTo.current = hash // once: a later refetch must not pull the visitor back
    const album = query.data.albums.find((entry) => entry.items.includes(hash.slice(7)))
    document.getElementById(album ? `album-${album.id}` : hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [query.data, hash, photoLink])

  // One profile view per page load once the profile is shown (WP-2.8); the server skips members, admins and repeats.
  const viewRecorded = useRef('')
  useEffect(() => {
    if (!query.data || viewRecorded.current === slug) return
    viewRecorded.current = slug
    const ref = params.get('ref')
    void recordProfileView(slug, ref === 'featured' ? params.get('place') ?? '' : undefined)
    if (ref === 'featured') {
      // Out of the address once counted: a copied link is not a visit from the paid place.
      const next = new URLSearchParams(params)
      next.delete('ref')
      next.delete('place')
      setParams(next, { replace: true })
    }
    // Came through a shared link: counted privately for the supplier's "Your shares" (owner request 2026-12-24).
    if (isShareRef(ref)) void recordShareVisit(slug, ref)
  }, [query.data, slug, params, setParams])

  // Back from sign-in with ?save=1 (guest tapped Save): save once, then drop the param.
  const me = useMe()
  const { isSaved, isLoading: favoritesLoading, toggle } = useFavorites()
  const autoSaved = useRef(false)
  useEffect(() => {
    if (params.get('save') !== '1' || !query.data || me.isLoading || favoritesLoading || autoSaved.current) return
    autoSaved.current = true
    const ownProfile = me.data?.suppliers.some((s) => s.slug === slug)
    if (me.data && !ownProfile && !isSaved(slug)) toggle(slug, () => saveFailed(SAVE_FAILED))
    const next = new URLSearchParams(params)
    next.delete('save')
    setParams(next, { replace: true })
  }, [params, query.data, me.isLoading, me.data, favoritesLoading, slug, isSaved, toggle, setParams])

  // Back from sign-in after a guest tapped Appreciate. Kept in this tab, not in the URL: appreciations are public,
  // so a shared link must never appreciate a photo for someone.
  const client = useQueryClient()
  useEffect(() => {
    if (!query.data || me.isLoading) return
    const id = takePendingAppreciation()
    const item = id && me.data ? query.data.portfolio.find((entry) => entry.id === id) : undefined
    if (!item?.id || item.appreciated) return
    setAppreciated(item.id, true)
      .then(() => {
        toast('Photo appreciated.')
        return client.invalidateQueries({ queryKey: discoveryKeys.detail(slug) })
      })
      .catch(() => toast('The appreciation could not be saved. Open the photo to try again.', { tone: 'error' }))
  }, [query.data, me.isLoading, me.data, slug, client])

  if (query.isPending) return <SkeletonProfile />
  if (!query.data) {
    return <PageLoadError error={query.error} title="Supplier not found" text="This profile is unavailable or is no longer published." back="Back to suppliers" onRetry={() => void query.refetch()} />
  }

  const supplier = query.data
  const portfolio = supplier.portfolio
  const contacts = [
    ['Email', supplier.contact.email],
    ['Phone', supplier.contact.phone],
    ['Facebook', supplier.contact.facebook],
    ['Instagram', supplier.contact.instagram],
    ['TikTok', supplier.contact.tiktok],
    ['Website', supplier.contact.website],
  ] as const
  const own = me.data?.suppliers.some((s) => s.slug === slug) ?? false
  // The API refuses an inquiry to your own business, so do not offer the form.
  const canMessage = !!supplier.contact.messenger_url && !own
  const web = supplier.contact.website ?? supplier.contact.facebook
  // Venue facts from the supplier's own data only: the largest package size and the public address.
  // Skipped when the highlights already state a capacity (from the category details), so it is not said twice.
  const capacity = presentation === 'venue' && !(supplier.highlights ?? []).some((line) => / guests$/.test(line))
    ? Math.max(0, ...supplier.packages.map((pkg) => pkg.max_guests ?? 0)) : 0
  const mapUrl = presentation === 'venue' && supplier.contact.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(supplier.contact.address)}`
    : null
  // Without a priced package, the cheapest priced service still beats "Price on request".
  const servicePrices = supplier.services.map((service) => Number(service.price_from ?? 0)).filter((price) => price > 0)
  // Without a package or a service there is nothing to open.
  const hasOffers = supplier.packages.length > 0 || supplier.services.length > 0
  const fromPrice = peso(supplier.min_package_price ?? (servicePrices.length > 0 ? Math.min(...servicePrices) : null))
  const cheapest = supplier.packages.find((pkg) => pkg.price_from != null && Number(pkg.price_from) === Number(supplier.min_package_price))
  const albums = supplier.albums
  const inAlbum = new Set(albums.flatMap((album) => album.items))
  const loose = portfolio.filter((item) => !item.id || !inAlbum.has(item.id))
  const toViewer = (item: (typeof portfolio)[number]): ViewerPhoto => ({
    id: item.id,
    url: item.image_url ?? '',
    video: item.video,
    srcset: item.srcset,
    width: item.width,
    height: item.height,
    alt: item.alt_text ?? item.caption ?? supplier.name,
    caption: item.caption ?? null,
    appreciations: item.appreciations,
    appreciated: item.appreciated,
    supplier: { slug: supplier.slug, name: supplier.name, category: supplier.categories[0]?.slug ?? null },
  })
  const stats = ([
    ['Portfolio items', portfolio.length],
    ['Photo views', supplier.views],
    ['Appreciations', supplier.appreciations],
    ['Saves', supplier.saves],
  ] as const).filter(([, n]) => n > 0)
  const since = supplier.published_at ? formatDate(supplier.published_at) : null
  const openAlbum = viewer?.album ? albums.find((album) => album.id === viewer.album) : undefined
  const viewerItems = openAlbum
    ? openAlbum.items.map((id) => portfolio.find((item) => item.id === id)).filter((item) => item !== undefined)
    : loose
  const viewerPhotos = viewerItems.map(toViewer)

  // Only a place the business serves has an open page of its own.
  const place = ({ slug, name }: { slug: string; name: string }) => supplier.service_areas.some((area) => area.slug === slug)
    ? <Link href={`/locations/${encodeURIComponent(slug)}`} className="text-brand-strong hover:underline">{name}</Link> : name

  // On phones only category and place stand under the name; these are at the top of the About tab there.
  const moreFacts = (className?: string) => (
    <>
      {capacity > 0 && <InfoRow className={className} icon={<UsersIcon />}>Up to {capacity.toLocaleString('en-PH')} guests</InfoRow>}
      {mapUrl && (
        <InfoRow className={className} icon={<MapIcon />}>
          <a href={mapUrl} target="_blank" rel="noreferrer" className="text-brand-strong hover:underline">Open in Google Maps</a>
        </InfoRow>
      )}
      {supplier.years_in_business != null && supplier.years_in_business > 0 && (
        <InfoRow className={className} icon={<ClockIcon />}>{supplier.years_in_business} {supplier.years_in_business === 1 ? 'year' : 'years'} in business</InfoRow>
      )}
      {supplier.event_types.length > 0 && (
        <InfoRow className={className} icon={<CalendarHeartIcon />}>Events: {supplier.event_types.map((e) => e.name).join(' · ')}</InfoRow>
      )}
      {supplier.service_areas.length > 0 && (
        <InfoRow className={className} icon={<NavigationArrowIcon />}>Serves {supplier.service_areas.map((area, i) => <Fragment key={area.slug}>{i > 0 && ', '}{place(area)}</Fragment>)}</InfoRow>
      )}
      {web && (
        <InfoRow className={className} icon={<GlobeIcon />}>
          <a href={web} target="_blank" rel="noreferrer" className="text-brand-strong hover:underline">
            {web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
          </a>
        </InfoRow>
      )}
    </>
  )
  const totals = (className: string) => stats.length > 0 && (
    <dl aria-label="Profile stats" className={className}>
      {stats.map(([label, n]) => (
        <div key={label} className="flex items-baseline gap-1.5 max-lg:flex-row-reverse lg:justify-between lg:gap-4">
          <dt>{label}</dt>
          <dd className="tabular-nums" title={n.toLocaleString('en-PH')}>{compactCount(n)}</dd>
        </div>
      ))}
    </dl>
  )

  const side = (
    <>
      {supplier.verification_status === 'verified' ? (
        <div className="mt-2 text-sm">
          <p className="inline-flex items-center gap-1.5 font-semibold text-success">
            <BadgeCheckIcon aria-hidden="true" className="size-4" /> Verified business
          </p>
          <p className="text-xs text-muted-foreground">We checked proof that this business really provides event services. This is not a guarantee of service quality.</p>
        </div>
      ) : (
        <div className="mt-2 text-sm text-muted-foreground">
          <p>Not yet verified by foreventsPh</p>
          <p className="text-xs">Verified means we checked proof that the business really provides event services.</p>
        </div>
      )}
      {(supplier.badges ?? []).some((badge) => badge.key !== 'verified') && (
        <ul aria-label="Badges" className="mt-3 flex flex-wrap gap-x-1.5 gap-y-3">
          {(supplier.badges ?? []).filter((badge) => badge.key !== 'verified').map((badge) => <li key={badge.key}><BadgeChip badgeKey={badge.key} label={badge.label} description={badge.description} /></li>)}
        </ul>
      )}
      {supplier.tagline && <p className="mt-3 text-muted-foreground">{supplier.tagline}</p>}
      {supplier.highlights?.length > 0 && (
        <div className="mt-4">
          <ul aria-label="Highlights" className="flex flex-wrap gap-2">
            {supplier.highlights.map((highlight) => (
              <li key={highlight} className="rounded-full border border-border px-3 py-1 text-sm">{highlight}</li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-muted-foreground">As stated by the supplier.</p>
        </div>
      )}
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 lg:mt-5 lg:grid">
        {supplier.categories.length > 0 && <InfoRow icon={<TagIcon />}>{supplier.categories.map((c) => c.name).join(', ')}</InfoRow>}
        {supplier.base_location && <InfoRow icon={<MapPinIcon />}>{place(supplier.base_location)}</InfoRow>}
        {moreFacts('max-lg:hidden')}
      </ul>
      {canMessage && (
        // Phones have the same button in the bar at the bottom.
        <Button size="lg" className="mt-6 w-full max-lg:hidden" onClick={() => setInquiryOpen(true)}>
          Message supplier
        </Button>
      )}
      {own && (
        <Button asChild size="lg" className="mt-6 w-full">
          <Link href={`/supplier/${supplier.slug}`}>Edit your profile</Link>
        </Button>
      )}
      {/* Stacked full-width actions, Behance profile pattern. */}
      <div className="mt-4 flex gap-2 lg:mt-3 lg:flex-col lg:gap-3">
        <SaveButton slug={supplier.slug} variant="block" onNote={saveFailed} className={ACTION} />
        <Button
          type="button"
          variant="outline"
          size="lg"
          className={ACTION}
          // The business itself gets the share card designs; visitors share the link.
          onClick={async () => {
            if (own) return setCardOpen(true)
            const note = await shareLink(`${supplier.name} on foreventsPh`, supplierShareUrl(supplier.slug))
            if (note) toast(note, { tone: note === 'Link copied' ? 'success' : 'error' })
          }}
        >
          <ShareIcon aria-hidden="true" />
          Share
        </Button>
        <AddToPlanButton target={{ supplier }} variant="block" className={ACTION} />
      </div>
      {/* Phones: one row that opens the same dialog. The full box would push the work off the first screens. */}
      {hasOffers && <button type="button" onClick={() => setOffers({ focus: null })} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-lg border border-border px-4 py-2 text-left text-sm transition-colors duration-150 hover:bg-muted lg:hidden">
        <TagIcon aria-hidden="true" className="size-5 shrink-0 text-brand-strong" />
        <span className="min-w-0 flex-1 font-semibold">{OFFERS_LABEL[presentation] ?? 'Packages and services'}</span>
        <span className="shrink-0 text-muted-foreground">{fromPrice === null ? PRICE_ON_REQUEST : `From ${fromPrice}`}</span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>}
      {hasOffers && <div className="mt-6 hidden rounded-lg border border-border px-5 py-4 lg:block">
        <h2 className="border-b border-border pb-3 font-semibold">{OFFERS_LABEL[presentation] ?? 'Packages'}</h2>
        <ul aria-label="Pricing" className="mt-1 divide-y divide-border">
          {supplier.packages.slice(0, PRICING_ROWS).map((pkg, index) => (
            <li key={index}>
              <button type="button" onClick={() => setOffers({ focus: index })} className="flex min-h-12 w-full items-center gap-3 py-2 text-left text-sm hover:text-brand-strong">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{pkg.name}</span>
                  <span className="block text-muted-foreground">{packagePrice(pkg)}{perHead(presentation, pkg)}</span>
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
          {(supplier.packages.length === 0 || supplier.packages.length > PRICING_ROWS || supplier.services.length > 0) && (
            <li>
              <button type="button" onClick={() => setOffers({ focus: null })} className="flex min-h-11 w-full items-center gap-3 py-2 text-left text-sm hover:text-brand-strong">
                <TagIcon aria-hidden="true" className="size-5 shrink-0 text-brand-strong" />
                <span className="min-w-0 flex-1">
                  {supplier.packages.length > 0
                    ? <span className="font-semibold">See all {supplier.packages.length > PRICING_ROWS ? `${supplier.packages.length} packages` : 'packages'}{supplier.services.length > 0 ? ' and services' : ''}</span>
                    : peso(supplier.min_package_price) === null
                      ? <span className="font-semibold">{fromPrice === null ? PRICE_ON_REQUEST : `Services from ${fromPrice}`}</span>
                      : <>Packages from <span className="font-semibold">{peso(supplier.min_package_price)}</span>{cheapest && perHead(presentation, cheapest)}</>}
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          )}
        </ul>
      </div>}
      {/* Real totals over public work; each hidden at 0, display only (WP-2.3, no fake numbers). */}
      {totals('mt-6 hidden gap-2.5 lg:grid')}
      {since && <p className="mt-2 hidden text-sm text-muted-foreground lg:block">On foreventsPh since {since}</p>}
      {cardOpen && <ShareCardDialog slug={supplier.slug} onClose={() => setCardOpen(false)} />}
    </>
  )

  return (
    <ProfileLayout name={supplier.name} bannerUrl={supplier.cover_url} avatarUrl={supplier.logo_url} side={side}>
      <Tabs.Root value={tab} onValueChange={(next) => setTab(next as Tab)}>
      <Tabs.List aria-label="Supplier information" className={tabBarClass}>
        {TABS.map((item) => <Tabs.Trigger key={item.key} value={item.key} className={tabClass(tab === item.key)}>{item.label}</Tabs.Trigger>)}
      </Tabs.List>

      <Tabs.Content value="work">
        <section className="pt-6">
          <h2 className="sr-only">Portfolio</h2>
          {albums.length > 0 && (
            <ul aria-label="Albums" className="mb-8 grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
              {albums.map((album) => (
                <li key={album.id}>
                  <button id={`album-${album.id}`} type="button" onClick={() => setViewer({ album: album.id, index: 0 })} className="group block w-full scroll-mt-24 text-left">
                    <span className="block aspect-[4/3] overflow-hidden rounded bg-muted">
                      {album.cover ? (
                        <FadeImage src={album.cover.url} srcSet={album.cover.srcset ?? undefined} sizes={IMAGE_SIZES.profile} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover group-hover:scale-[1.02] group-focus-visible:scale-[1.02]" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-muted-foreground"><AlbumIcon aria-hidden="true" className="size-8" /></span>
                      )}
                    </span>
                    <span className="mt-2 block truncate font-semibold">{album.title}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {[album.event_type?.name, monthLabel(album.event_month), album.layout === 'pairs' ? 'Before & after' : null, `${album.count} ${album.count === 1 ? 'item' : 'items'}`].filter(Boolean).join(' · ')}
                    </span>
                    {album.tags.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Tags">
                        {album.tags.map((tag) => <span key={tag} className="rounded-full border border-border px-2.5 py-0.5 text-xs">{tag}</span>)}
                      </span>
                    )}
                  </button>
                  {/* Accepted credits (WP-2.17): outside the button, so it opens its own list. */}
                  <CollaboratorsPopover owner={{ name: supplier.name, slug: supplier.slug, logo_url: supplier.logo_url ?? null }} collaborators={album.collaborators} className="mt-1" />
                </li>
              ))}
            </ul>
          )}
          {albums.length > 0 && loose.length > 0 && <h3 className="mb-3 text-lg font-semibold">More work</h3>}
          {loose.length ? (
            // Uniform 4:3 grid (Behance profile, owner 2026-12-24); the viewer shows each photo whole.
            <ul aria-label="Work" className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
              {loose.map((item, index) => (
                <li key={item.id ?? item.image_url}>
                  {item.video ? (
                    <button id={item.id ? `photo-${item.id}` : undefined} type="button" onClick={() => setViewer({ album: null, index })} aria-label={`Play video: ${item.caption ?? supplier.name}`} className="group relative block aspect-[4/3] w-full scroll-mt-24 overflow-hidden rounded bg-foreground text-white">
                      {/* Branded placeholder: third-party thumbnails are never hotlinked (UI_UX §19). */}
                      <span className="flex h-full items-center justify-center"><PlayIcon aria-hidden="true" className="size-10" /></span>
                    </button>
                  ) : (
                    <button id={item.id ? `photo-${item.id}` : undefined} type="button" onClick={() => setViewer({ album: null, index })} className="group relative block aspect-[4/3] w-full scroll-mt-24 overflow-hidden rounded bg-muted">
                      <FadeImage
                        src={item.image_url ?? undefined}
                        srcSet={item.srcset ?? undefined}
                        sizes={IMAGE_SIZES.profile}
                        alt={item.alt_text ?? item.caption ?? supplier.name}
                        width={item.width ?? undefined}
                        height={item.height ?? undefined}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover group-hover:scale-[1.02] group-focus-visible:scale-[1.02]"
                      />
                      {/* Hover details (Behance pattern); the caption also shows below, so nothing is hover-only. */}
                      <span data-hover-details aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-4 pt-12 text-left text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                        {item.caption && <span className="block truncate font-semibold">{item.caption}</span>}
                        <span className="block truncate text-sm text-white/85">{supplier.name}</span>
                      </span>
                    </button>
                  )}
                  {(item.caption || item.appreciations > 0 || item.views > 0) && (
                    <div className="mt-2 flex items-center gap-3">
                      <span className="min-w-0 truncate text-sm font-semibold">{item.caption}</span>
                      <span className="ml-auto flex shrink-0 items-center gap-3 text-xs font-semibold text-muted-foreground">
                        <Count n={item.appreciations} label="appreciations" icon={<ThumbsUpIcon aria-hidden="true" className="size-4" />} />
                        <Count n={item.views} label="views" icon={<EyeIcon aria-hidden="true" className="size-4" />} />
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : albums.length > 0 || supplier.collaborations.length > 0 ? null : (
            <p className="py-16 text-center text-muted-foreground">No public portfolio images are available yet.</p>
          )}
          {supplier.collaborations.length > 0 && (
            // Other suppliers' albums that credit this one (WP-2.17): their work, labelled and linked to its owner.
            <section aria-labelledby="collaborations-heading" className="mt-10 border-t border-border pt-6">
              <h3 id="collaborations-heading" className="text-lg font-semibold">Collaborations</h3>
              <p className="mb-4 text-sm text-muted-foreground">Events {supplier.name} worked on with other suppliers. The work belongs to the supplier named on each album.</p>
              <ul aria-label="Collaborations" className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
                {supplier.collaborations.map((entry) => (
                  <li key={entry.album.id}>
                    <Link href={`/suppliers/${entry.owner.slug}${entry.album.photo ? `#photo-${entry.album.photo}` : ''}`} className="group block">
                      <span className="block aspect-[4/3] overflow-hidden rounded bg-muted">
                        {entry.cover?.url ? (
                          <FadeImage src={entry.cover.url} srcSet={entry.cover.srcset ?? undefined} sizes={IMAGE_SIZES.profile} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover group-hover:scale-[1.02] group-focus-visible:scale-[1.02]" />
                        ) : (
                          <span className="flex h-full items-center justify-center text-muted-foreground"><AlbumIcon aria-hidden="true" className="size-8" /></span>
                        )}
                      </span>
                      <span className="mt-2 block truncate font-semibold group-hover:underline">{entry.album.title}</span>
                      <span className="block truncate text-sm text-muted-foreground">by {entry.owner.name}{entry.role ? ` · ${entry.role}` : ''}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      </Tabs.Content>

      <Tabs.Content value="about">
        <section className="grid gap-8 pt-6 md:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="mb-6 lg:hidden">
              <ul className="grid gap-1">{moreFacts()}</ul>
              {totals('mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm')}
              {since && <p className="mt-2 text-sm text-muted-foreground">On foreventsPh since {since}</p>}
            </div>
            <h2 className="text-lg font-semibold">About {supplier.name}</h2>
            <p className="mt-3 whitespace-pre-line text-muted-foreground">{supplier.description || 'More information about this supplier will be added soon.'}</p>
            {supplier.attributes?.length > 0 && (
              <div className="mt-6">
                <h3 className="font-semibold">Details</h3>
                <p className="text-sm text-muted-foreground">As stated by the supplier. The Verified badge does not cover these.</p>
                {supplier.attributes.map((group) => (
                  <div key={group.category.slug} className="mt-4">
                    {supplier.attributes.length > 1 && <h4 className="text-sm font-semibold">{group.category.name}</h4>}
                    <dl className="mt-1 grid gap-1 text-sm">
                      {group.items.map((item) => (
                        <div key={item.key} className="flex flex-wrap gap-x-2">
                          <dt className="text-muted-foreground">{item.label}:</dt>
                          <dd>{item.values.join(', ')}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setReportOpen(true)} className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground underline hover:text-foreground">
              <FlagIcon aria-hidden="true" className="size-4" /> Report this profile
            </button>
          </div>
          <aside className="rounded-lg bg-muted p-5">
            <h2 className="font-semibold">Contact information</h2>
            {contacts.filter(([, value]) => value).map(([label, value]) => (
              <p key={label} className="mt-3 text-sm break-words">
                <span className="text-muted-foreground">{label}: </span>
                {value?.startsWith('http') ? (
                  <a className="text-brand-strong underline" href={value} target="_blank" rel="noreferrer">{value}</a>
                ) : value?.includes('@') && label === 'Email' ? (
                  <a className="text-brand-strong underline" href={mailto(value)}>{value}</a>
                ) : (
                  value
                )}
              </p>
            ))}
            {supplier.contact.address && <p className="mt-3 text-sm">{supplier.contact.address}</p>}
            {!contacts.some(([, v]) => v) && !supplier.contact.address && <p className="mt-3 text-sm text-muted-foreground">No public contact details provided.</p>}
          </aside>
        </section>
      </Tabs.Content>
      </Tabs.Root>

      {more && more.entries.length > 0 && <MoreFromRankingStrip more={more} />}
      {supplier.categories[0] && (
        <p className="mt-10 border-t border-border pt-4">
          <Link href={`/categories/${encodeURIComponent(supplier.categories[0].slug)}`} className="group inline-flex min-h-11 items-center gap-1 font-semibold text-brand-strong hover:underline">
            More {supplier.categories[0].name} suppliers
            <ChevronRightIcon aria-hidden="true" className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
        </p>
      )}

      {/* Phones: stays at the bottom while the work is on screen, so the way to ask is never scrolled away. */}
      {canMessage && (
        <div data-bottom-bar className="sticky bottom-0 z-20 -mx-4 mt-8 border-t border-border bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 lg:hidden">
          <Button size="lg" className="w-full" onClick={() => setInquiryOpen(true)}><span className="truncate">Message {supplier.name}</span></Button>
        </div>
      )}

      {viewer !== null && viewerPhotos[viewer.index] && (
        <PhotoViewer
          photos={viewerPhotos}
          index={viewer.index}
          onIndex={(index) => setViewer({ ...viewer, index })}
          onClose={() => setViewer(null)}
          title={openAlbum?.title}
          pairs={openAlbum?.layout === 'pairs'}
        />
      )}
      {offers && (
        <OffersDialog
          supplier={supplier}
          // A link from Full packages names the package.
          focus={offers.focus ?? (params.has('package') ? supplier.packages.findIndex((pkg) => pkg.id === params.get('package')) : null)}
          onClose={() => {
            setOffers(null)
            if (params.get('tab') === 'services') setParams({}, { replace: true })
          }}
          onMessage={canMessage ? (interest, opener) => {
            setOffers(null)
            setOffer({ interest, opener })
            setInquiryOpen(true)
          } : undefined}
        />
      )}
      {inquiryOpen && canMessage && <SupplierInquiryDialog supplier={supplier} interest={offer?.interest} returnTo={offer?.opener} onClose={() => { setInquiryOpen(false); setOffer(undefined) }} />}
      {reportOpen && <ReportDialog target={{ type: 'supplier', slug: supplier.slug }} subject="this profile" onClose={() => setReportOpen(false)} />}
    </ProfileLayout>
  )
}

export default SupplierPage

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheckIcon, ChatIcon, ClockIcon, FlagIcon, MapPinIcon, ShareIcon, TagIcon } from 'dafyn'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from '@/hooks/use-search-params'
import { InfoRow, ProfileLayout } from '@/components/profile/profile-layout'
import { AboutSection } from '@/components/public/profile/about-section'
import { ContactSection } from '@/components/public/profile/contact-section'
import { InquiryBar } from '@/components/public/profile/inquiry-bar'
import { OffersSection } from '@/components/public/profile/offers-section'
import { SectionNav } from '@/components/public/profile/section-nav'
import { SimilarSuppliers } from '@/components/public/profile/similar-suppliers'
import { WorkSection } from '@/components/public/profile/work-section'
import { ProfileSkeleton } from '@/components/public/skeletons'
import { PageLoadError } from '@/components/public/page-load-error'
import { PhotoViewer, type ViewerPhoto } from '@/components/public/photo-viewer'
import { ReportDialog } from '@/components/public/report-dialog'
import { SaveButton } from '@/components/public/save-button'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import { Button } from '@/components/ui/button'
import { useFavorites } from '@/hooks/use-favorites'
import { useMe } from '@/hooks/use-me'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { PRICE_ON_REQUEST, perHead, peso, priceUnitLabel } from '@/lib/format/price'
import { yearsInBusiness } from '@/lib/format/years'
import { setAppreciated, takePendingAppreciation } from '@/lib/public/appreciations'
import { discoveryKeys, getSupplier, type PublicSupplier } from '@/lib/public/discovery'
import { ShareCardDialog } from '@/components/supplier/share-card-dialog'
import { facebookShareUrl, shareLink, supplierShareUrl } from '@/lib/public/share'
import { recordProfileView } from '@/lib/public/supplier-activity'
import { scrollBehavior } from '@/lib/motion/reduced-motion'
import { cn } from '@/lib/utils'

/** What the offer is called and whether it comes before the work, by the main category's presentation (WP-2.12, §7). */
const OFFERS: Record<PublicSupplier['presentation'], { nav: string; heading: string; first?: boolean }> = {
  gallery: { nav: 'Services', heading: 'Services and packages' },
  venue: { nav: 'Packages', heading: 'Packages and rates' },
  performer: { nav: 'Packages', heading: 'Packages and rates' },
  menu: { nav: 'Menus & packages', heading: 'Menus and packages', first: true },
  catalog: { nav: 'Catalog', heading: 'Catalog', first: true },
}

/** Public supplier profile, Behance profile layout (ADR-0005, UI_UX_GUIDELINES §9). */
export function SupplierPage({ slug }: { slug: string }) {
  const [params, setParams] = useSearchParams()
  // The server never sees the #photo-… fragment, so read it from the browser.
  const { hash } = window.location
  // The open viewer: an album's items, or the loose "More work" items (album null).
  const [viewer, setViewer] = useState<{ album: string | null; index: number } | null>(null)
  // The open inquiry form, with the service or package it is about (null: none chosen).
  const [inquiry, setInquiry] = useState<{ about?: string } | null>(null)
  const messageButton = useRef<HTMLButtonElement>(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [shareNote, setShareNote] = useState('')
  const [cardOpen, setCardOpen] = useState(false)
  // A More Like This link opens another profile on this same page component: close the viewer.
  const [viewedSlug, setViewedSlug] = useState(slug)
  if (viewedSlug !== slug) {
    setViewedSlug(slug)
    setViewer(null)
  }
  const query = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug), enabled: !!slug })
  const photoLink = hash.startsWith('#photo-')
  usePublicSeo(
    query.data?.name ?? 'Supplier profile',
    query.data?.tagline ?? query.data?.description ?? 'View this event supplier profile, services, packages, and portfolio.',
  )

  // A feed card links to #photo-{id}: bring that photo (or the album holding it) into view once the profile has loaded.
  useEffect(() => {
    if (!query.data || !photoLink) return
    const album = query.data.albums.find((entry) => entry.items.includes(hash.slice(7)))
    document.getElementById(album ? `album-${album.id}` : hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [query.data, hash, photoLink])

  // A shared section link (#services, or ?tab=services from before the profile was one page) opens there. Only on
  // arrival: the section menu changes the address too, and must not pull the page back later.
  const arrived = useRef('')
  const oldTab = params.get('tab')
  useEffect(() => {
    if (!query.data || arrived.current === slug) return
    arrived.current = slug
    const section = photoLink ? null : hash.slice(1) || oldTab
    if (section) document.getElementById(section)?.scrollIntoView({ block: 'start' })
  }, [query.data, slug, hash, photoLink, oldTab])

  // One profile view per page load once the profile is shown (WP-2.8); the server skips members, admins and repeats.
  const viewRecorded = useRef('')
  useEffect(() => {
    if (!query.data || viewRecorded.current === slug) return
    viewRecorded.current = slug
    void recordProfileView(slug)
  }, [query.data, slug])

  // Back from sign-in with ?save=1 (guest tapped Save): save once, then drop the param.
  const me = useMe()
  const { isSaved, isLoading: favoritesLoading, toggle } = useFavorites()
  const autoSaved = useRef(false)
  useEffect(() => {
    if (params.get('save') !== '1' || !query.data || me.isLoading || favoritesLoading || autoSaved.current) return
    autoSaved.current = true
    const own = me.data?.suppliers.some((s) => s.slug === slug)
    if (me.data && !own && !isSaved(slug)) toggle(slug)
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
        setShareNote('Photo appreciated.')
        return client.invalidateQueries({ queryKey: discoveryKeys.detail(slug) })
      })
      .catch(() => setShareNote('The appreciation could not be saved. Open the photo to try again.'))
  }, [query.data, me.isLoading, me.data, slug, client])

  if (query.isPending) return <ProfileSkeleton />
  if (query.isError) {
    return <PageLoadError error={query.error} title="Supplier not found" text="This profile is unavailable or is no longer published." back="Back to suppliers" onRetry={() => void query.refetch()} />
  }

  const supplier = query.data
  const portfolio = supplier.portfolio
  const cheapest = supplier.packages.find((pkg) => pkg.price_from != null && Number(pkg.price_from) === Number(supplier.min_package_price))
  const minPrice = peso(supplier.min_package_price)
  // Without package prices, the lowest service price with its unit; "Price on request" only when there is neither.
  const cheapestService = supplier.services.filter((service) => peso(service.price_from)).sort((a, b) => Number(a.price_from) - Number(b.price_from))[0]
  const price = minPrice
    ? { label: 'Packages from', amount: `${minPrice}${cheapest ? perHead(supplier.presentation, cheapest) : ''}` }
    : cheapestService ? { label: 'Services from', amount: `${peso(cheapestService.price_from)} ${priceUnitLabel(cheapestService.price_unit)}`.trim() } : null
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
  const openAlbum = viewer?.album ? albums.find((album) => album.id === viewer.album) : undefined
  const viewerItems = openAlbum
    ? openAlbum.items.map((id) => portfolio.find((item) => item.id === id)).filter((item) => item !== undefined)
    : loose
  const viewerPhotos = viewerItems.map(toViewer)

  const canMessage = !!supplier.contact.messenger_url
  const ask = canMessage ? (about: string) => setInquiry({ about }) : undefined
  const shareUrl = supplierShareUrl(supplier.slug)
  const offers = OFFERS[supplier.presentation]
  const years = yearsInBusiness(supplier.years_in_business)

  const work = { id: 'work', nav: 'Work', heading: 'Work', show: portfolio.length > 0,
    body: <WorkSection key={slug} supplier={supplier} loose={loose} linkedPhoto={photoLink ? hash.slice(7) : null} onOpen={(album, index) => setViewer({ album, index })} /> }
  const services = { id: 'services', nav: offers.nav, heading: offers.heading, show: supplier.services.length + supplier.packages.length > 0,
    body: <OffersSection supplier={supplier} onAsk={ask} /> }
  // An empty section is left out, with its menu entry.
  const sections = [
    ...(offers.first ? [services, work] : [work, services]),
    { id: 'about', nav: 'About', heading: `About ${supplier.name}`, show: true, body: <AboutSection supplier={supplier} /> },
    { id: 'contact', nav: 'Contact', heading: `Contact ${supplier.name}`, show: true, body: <ContactSection supplier={supplier} onMessage={canMessage ? () => setInquiry({}) : undefined} /> },
  ].filter((section) => section.show)

  const side = (
    <>
      {supplier.verification_status === 'verified' && (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-success">
          <BadgeCheckIcon aria-hidden="true" className="size-4" /> Verified business
        </p>
      )}
      {supplier.tagline && <p className="mt-2 text-lg text-pretty">{supplier.tagline}</p>}
      <ul className="mt-4">
        {supplier.categories.length > 0 && <InfoRow icon={<TagIcon />}>{supplier.categories.map((c) => c.name).join(', ')}</InfoRow>}
        {supplier.base_location && <InfoRow icon={<MapPinIcon />}>{supplier.base_location.name}</InfoRow>}
        {years && <InfoRow icon={<ClockIcon />}>{years}</InfoRow>}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        {price ? <>{price.label} <span className="text-lg font-semibold text-foreground">{price.amount}</span></> : <span className="font-semibold text-foreground">{PRICE_ON_REQUEST}</span>}
      </p>
      {canMessage ? (
        <Button ref={messageButton} size="lg" className="mt-4 w-full" onClick={() => setInquiry({})}>
          <ChatIcon aria-hidden="true" /> Message supplier
        </Button>
      ) : (
        <Button size="lg" className="mt-4 w-full" onClick={() => document.getElementById('contact')?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })}>
          See contact details
        </Button>
      )}
      <div className="mt-3 flex gap-3">
        <SaveButton slug={supplier.slug} variant="block" className="flex-1" />
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="flex-1"
          // The business itself gets the share card designs; visitors share the link.
          onClick={async () => me.data?.suppliers.some((s) => s.slug === slug)
            ? setCardOpen(true)
            : setShareNote(await shareLink(`${supplier.name} on foreventsPh`, shareUrl))}
        >
          <ShareIcon aria-hidden="true" />
          Share
        </Button>
      </div>
      <a href={facebookShareUrl(shareUrl)} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong hover:underline">Share on Facebook</a>
      {/* Always mounted so screen readers announce the text when it changes. */}
      <p role="status" className="text-sm text-muted-foreground">{shareNote}</p>
      {supplier.highlights.length > 0 && (
        <div className="mt-3">
          <ul aria-label="Highlights" className="flex flex-wrap gap-2">
            {supplier.highlights.map((highlight) => (
              <li key={highlight} className="rounded-full border border-border px-3 py-1 text-sm">{highlight}</li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-muted-foreground">As stated by the supplier.</p>
        </div>
      )}
      {cardOpen && <ShareCardDialog slug={supplier.slug} onClose={() => setCardOpen(false)} />}
    </>
  )

  return (
    <ProfileLayout landing name={supplier.name} bannerUrl={supplier.cover_url} bannerSrcSet={supplier.cover_srcset} avatarUrl={supplier.logo_url} side={side}>
      <SectionNav key={slug} sections={sections.map(({ id, nav }) => ({ id, label: nav }))} />
      {sections.map((section, i) => (
        <section key={section.id} id={section.id} aria-labelledby={`${section.id}-heading`} className={cn('scroll-mt-32', i === 0 ? 'pt-6' : 'pt-14')}>
          {/* The first section starts right under the menu that names it. */}
          <h2 id={`${section.id}-heading`} className={i === 0 ? 'sr-only' : 'mb-5 text-2xl font-semibold tracking-tight break-words'}>{section.heading}</h2>
          {section.body}
        </section>
      ))}
      <SimilarSuppliers supplier={supplier} />
      <button type="button" onClick={() => setReportOpen(true)} className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground underline hover:text-foreground">
        <FlagIcon aria-hidden="true" className="size-4" /> Report this profile
      </button>

      {canMessage && <InquiryBar name={supplier.name} price={price ? `${price.label} ${price.amount}` : null} after={messageButton} before="contact" onMessage={() => setInquiry({})} />}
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
      {inquiry && canMessage && <SupplierInquiryDialog supplier={supplier} interest={inquiry.about} onClose={() => setInquiry(null)} />}
      {reportOpen && <ReportDialog target={{ type: 'supplier', slug: supplier.slug }} subject="this profile" onClose={() => setReportOpen(false)} />}
    </ProfileLayout>
  )
}

export default SupplierPage

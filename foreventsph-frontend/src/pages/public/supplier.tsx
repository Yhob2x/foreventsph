import { useQuery } from '@tanstack/react-query'
import { BadgeCheckIcon, GlobeIcon, MapPinIcon, NavigationArrowIcon, TagIcon } from 'dafyn'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { InfoRow, Masonry, ProfileLayout, ProfileTabs } from '@/components/profile/profile-layout'
import { tabClass } from '@/components/profile/tab-class'
import { MoreLikeThis } from '@/components/public/more-like-this'
import { SaveButton } from '@/components/public/save-button'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import { Button } from '@/components/ui/button'
import { useFavorites } from '@/hooks/use-favorites'
import { useMe } from '@/hooks/use-me'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { PRICE_ON_REQUEST, packagePrice, peso, servicePrice } from '@/lib/format/price'
import { discoveryKeys, getSupplier } from '@/lib/public/discovery'

type Tab = 'work' | 'services' | 'about'
const TABS: { key: Tab; label: string }[] = [
  { key: 'work', label: 'Work' },
  { key: 'services', label: 'Services' },
  { key: 'about', label: 'About' },
]

/** Public supplier profile, Behance profile layout (ADR-0005, UI_UX_GUIDELINES §9). */
export function SupplierPage() {
  const { slug = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  // Tabs live in the URL so a shared link opens the same tab (UI_UX_GUIDELINES §7).
  const tab: Tab = TABS.some((t) => t.key === params.get('tab')) ? (params.get('tab') as Tab) : 'work'
  const setTab = (next: Tab) => setParams(next === 'work' ? {} : { tab: next }, { replace: true })
  const [activeImage, setActiveImage] = useState<number | null>(null)
  const [inquiryOpen, setInquiryOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  // A More Like This link opens another profile on this same page component: close the viewer.
  const [viewedSlug, setViewedSlug] = useState(slug)
  if (viewedSlug !== slug) {
    setViewedSlug(slug)
    setActiveImage(null)
    setMoreOpen(false)
  }
  const query = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug), enabled: !!slug })
  usePublicSeo(
    query.data?.name ?? 'Supplier profile',
    query.data?.tagline ?? query.data?.description ?? 'View this event supplier profile, services, packages, and portfolio.',
  )

  // A feed card links to #photo-{id}: bring that photo into view once the profile has loaded.
  useEffect(() => {
    if (query.data && hash.startsWith('#photo-')) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [query.data, hash])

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

  if (query.isPending) return <div role="status" className="mx-auto max-w-7xl px-4 py-16 text-muted-foreground">Loading supplier profile…</div>
  if (query.isError)
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <h1 className="text-2xl font-semibold">Supplier not found</h1>
        <p className="mt-2 text-muted-foreground">This profile is unavailable or is no longer published.</p>
        <Link to="/explore" className="mt-4 inline-block underline">Back to suppliers</Link>
      </div>
    )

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
  const step = (delta: number) => setActiveImage((i) => (i === null ? null : (i + delta + portfolio.length) % portfolio.length))
  const web = supplier.contact.website ?? supplier.contact.facebook
  const mainCategory = supplier.categories[0]?.slug

  const side = (
    <>
      {supplier.verification_status === 'verified' && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-success">
          <BadgeCheckIcon aria-hidden="true" className="size-4" /> Verified business
        </p>
      )}
      {supplier.tagline && <p className="mt-3 text-muted-foreground">{supplier.tagline}</p>}
      <ul className="mt-5 grid gap-1">
        {supplier.categories.length > 0 && <InfoRow icon={<TagIcon />}>{supplier.categories.map((c) => c.name).join(', ')}</InfoRow>}
        {supplier.base_location && <InfoRow icon={<MapPinIcon />}>{supplier.base_location.name}</InfoRow>}
        {supplier.service_areas.length > 0 && (
          <InfoRow icon={<NavigationArrowIcon />}>Serves {supplier.service_areas.map((a) => a.name).join(', ')}</InfoRow>
        )}
        {web && (
          <InfoRow icon={<GlobeIcon />}>
            <a href={web} target="_blank" rel="noreferrer" className="text-brand-strong hover:underline">
              {web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
            </a>
          </InfoRow>
        )}
      </ul>
      <p className="mt-5 text-sm text-muted-foreground">
        Packages from <span className="font-semibold text-foreground">{peso(supplier.min_package_price) ?? PRICE_ON_REQUEST}</span>
      </p>
      {supplier.contact.messenger_url && (
        <Button size="lg" className="mt-5 w-full" onClick={() => setInquiryOpen(true)}>
          Message supplier
        </Button>
      )}
      <SaveButton slug={supplier.slug} variant="block" className="mt-3" />
    </>
  )

  return (
    <ProfileLayout name={supplier.name} bannerUrl={supplier.cover_url} avatarUrl={supplier.logo_url} side={side}>
      <ProfileTabs label="Supplier information">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)} className={tabClass(tab === item.key)}>
            {item.label}
          </button>
        ))}
      </ProfileTabs>

      {tab === 'work' && (
        <section className="pt-6">
          <h2 className="sr-only">Portfolio</h2>
          {portfolio.length ? (
            <Masonry>
              {portfolio.map((item, index) => (
                <button key={item.image_url} id={item.id ? `photo-${item.id}` : undefined} type="button" onClick={() => setActiveImage(index)} className="block w-full scroll-mt-24 overflow-hidden rounded bg-muted">
                  <img
                    src={item.image_url}
                    alt={item.alt_text ?? item.caption ?? supplier.name}
                    width={item.width ?? undefined}
                    height={item.height ?? undefined}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-full transition-opacity hover:opacity-90"
                  />
                </button>
              ))}
            </Masonry>
          ) : (
            <p className="py-16 text-center text-muted-foreground">No public portfolio images are available yet.</p>
          )}
        </section>
      )}

      {tab === 'services' && (
        <section className="grid gap-4 pt-6 md:grid-cols-2">
          <h2 className="sr-only">Packages and services</h2>
          {supplier.packages.length ? (
            supplier.packages.map((pkg, index) => (
              <article key={index} className="rounded-lg border border-border p-5">
                <h3 className="text-lg font-semibold">{pkg.name}</h3>
                {pkg.description && <p className="mt-2 text-sm text-muted-foreground">{pkg.description}</p>}
                <p className="mt-4 font-semibold">
                  {packagePrice(pkg)}
                </p>
                {pkg.inclusions.length > 0 && (
                  <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-muted-foreground">
                    {pkg.inclusions.map((v, i) => <li key={i}>{v}</li>)}
                  </ul>
                )}
              </article>
            ))
          ) : (
            <p className="text-muted-foreground">No public packages listed.</p>
          )}
          {supplier.services.length > 0 && (
            <div className="md:col-span-2">
              <h3 className="mt-4 font-semibold">Services</h3>
              <ul className="mt-3 space-y-3">
                {supplier.services.map((service, i) => (
                  <li key={i}>
                    <p className="font-medium">{service.name} <span className="font-normal text-muted-foreground">· {servicePrice(service)}</span></p>
                    {service.description && <p className="text-sm text-muted-foreground">{service.description}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {tab === 'about' && (
        <section className="grid gap-8 pt-6 md:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="text-lg font-semibold">About {supplier.name}</h2>
            <p className="mt-3 whitespace-pre-line text-muted-foreground">{supplier.description || 'More information about this supplier will be added soon.'}</p>
          </div>
          <aside className="rounded-lg bg-muted p-5">
            <h2 className="font-semibold">Contact information</h2>
            {contacts.filter(([, value]) => value).map(([label, value]) => (
              <p key={label} className="mt-3 text-sm break-words">
                <span className="text-muted-foreground">{label}: </span>
                {value?.startsWith('http') ? (
                  <a className="text-brand-strong underline" href={value} target="_blank" rel="noreferrer">{value}</a>
                ) : value?.includes('@') && label === 'Email' ? (
                  <a className="text-brand-strong underline" href={`mailto:${value}`}>{value}</a>
                ) : (
                  value
                )}
              </p>
            ))}
            {supplier.contact.address && <p className="mt-3 text-sm">{supplier.contact.address}</p>}
            {!contacts.some(([, v]) => v) && !supplier.contact.address && <p className="mt-3 text-sm text-muted-foreground">No public contact details provided.</p>}
          </aside>
        </section>
      )}

      {activeImage !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Portfolio image viewer"
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setActiveImage(null)
            if (e.key === 'ArrowRight') step(1)
            if (e.key === 'ArrowLeft') step(-1)
          }}
        >
          <div className="absolute top-5 right-5 flex gap-2">
            {mainCategory && (
              <Button variant="outline" aria-expanded={moreOpen} aria-controls="more-like-this" onClick={() => setMoreOpen((open) => !open)}>
                More Like This
              </Button>
            )}
            <SaveButton slug={supplier.slug} variant="viewer" />
            <Button autoFocus variant="outline" onClick={() => setActiveImage(null)}>Close</Button>
          </div>
          <Button variant="outline" className="absolute left-3" onClick={() => step(-1)}>Previous</Button>
          <div className="flex max-h-full w-full max-w-5xl flex-col items-center gap-4">
            <figure className="min-h-0">
              <img src={portfolio[activeImage].image_url} alt={portfolio[activeImage].alt_text ?? supplier.name} className={`${moreOpen ? 'max-h-[55vh]' : 'max-h-[78vh]'} max-w-full object-contain`} />
              <figcaption className="mt-3 text-center text-sm text-white">{portfolio[activeImage].caption}</figcaption>
            </figure>
            {moreOpen && mainCategory && (
              <section id="more-like-this" aria-label="More Like This" className="w-full">
                <h2 className="mb-2 text-sm font-semibold text-white">More Like This</h2>
                <MoreLikeThis category={mainCategory} excludeSlug={supplier.slug} />
              </section>
            )}
          </div>
          <Button variant="outline" className="absolute right-3" onClick={() => step(1)}>Next</Button>
        </div>
      )}
      {inquiryOpen && supplier.contact.messenger_url && <SupplierInquiryDialog supplier={supplier} onClose={() => setInquiryOpen(false)} />}
    </ProfileLayout>
  )
}

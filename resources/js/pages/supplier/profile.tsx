import { useQuery } from '@tanstack/react-query'
import { BadgeCheckIcon, CameraIcon, ChatIcon, CloseIcon, GlobeIcon, ImagePlusIcon, MapPinIcon, NavigationArrowIcon, PlayIcon, PlusIcon, QuoteIcon, ShareIcon, ShieldCheckIcon, TagIcon, UploadIcon } from 'dafyn'
import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { Link, router } from '@inertiajs/react'
import { usePageUrl, useSearchParams } from '@/hooks/use-search-params'
import { FormAlert } from '@/components/auth/form-alert'
import { InfoRow, Masonry, ProfileLayout, ProfileNav } from '@/components/profile/profile-layout'
import { tabClass } from '@/components/profile/tab-class'
import { ProfileChecklist } from '@/components/profile/profile-checklist'
import { OfflineBanner } from '@/components/supplier/offline-banner'
import { PlanBadge } from '@/components/supplier/plan-compare'
import { PublishCard } from '@/components/supplier/publish-card'
import { FadeImage } from '@/components/public/fade-image'
import { AddBusiness } from '@/components/supplier/add-business'
import { AttributesSection } from '@/components/supplier/attributes-section'
import { BusinessSwitcher } from '@/components/supplier/business-switcher'
import { ContactSection } from '@/components/supplier/contact-section'
import { DeleteBusinessSection } from '@/components/supplier/delete-business-section'
import { DetailsSection } from '@/components/supplier/details-section'
import { useNewCounts, waiting } from '@/components/supplier/new-counts'
import { ImagesSection } from '@/components/supplier/images-section'
import { ShareCardDialog } from '@/components/supplier/share-card-dialog'
import { SelectionSection } from '@/components/supplier/selection-section'
import { SkeletonPanel, SkeletonPhotos, SkeletonProfile } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness, useEntitlements } from '@/hooks/use-business'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { MAX_CATEGORIES, type Business } from '@/lib/supplier/api'
import { attributesKey, getAttributes } from '@/lib/supplier/attributes-api'
import { businessStatusLabel, canSubmitForReview, isStarting, missingItems, missingItemTab } from '@/lib/supplier/status'
import { getPortfolio, isPublicPhoto, pollWhileProcessing, portfolioKey } from '@/lib/supplier/portfolio-api'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { UnsavedContext, confirmDiscard } from '@/lib/unsaved'

/** Profile tabs (Behance-style): each opens under the same banner and info column. A business that is not online yet sees only the `start` ones (WP-9.12). */
const TABS = [
  { label: 'Work', path: '', start: true },
  { label: 'Services', path: '/services', start: true },
  { label: 'Inquiries', path: '/inquiries' },
  { label: 'Leads', path: '/leads' },
  { label: 'Promo Studio', path: '/promo' },
  { label: '|', path: '', divider: true },
  { label: 'Verification', path: '/verification', start: true },
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Recognition', path: '/recognition' },
  { label: 'Plan', path: '/plan' },
]

/** Tab pages that open under the profile header, keyed by the URL segment after the slug. Each loads when it is opened. */
const TAB_PAGES: Record<string, ComponentType> = {
  photos: lazy(() => import('@/pages/supplier/portfolio')),
  services: lazy(() => import('@/pages/supplier/services-packages')),
  inquiries: lazy(() => import('@/pages/supplier/inquiries')),
  leads: lazy(() => import('@/pages/supplier/leads')),
  promo: lazy(() => import('@/pages/supplier/promo')),
  verification: lazy(() => import('@/pages/supplier/verification')),
  dashboard: lazy(() => import('@/pages/supplier/overview')),
  recognition: lazy(() => import('@/pages/supplier/recognition')),
  plan: lazy(() => import('@/pages/supplier/plan')),
}

/** The business's own Facebook link or website, opened in a new tab like on the public profile. */
function OutLink({ url }: { url: string }) {
  return <a href={url} target="_blank" rel="noreferrer" className="text-brand-strong hover:underline">{url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>
}

function AddRow({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-3 text-left text-sm text-muted-foreground hover:text-brand-strong hover:underline sm:min-h-8 [&_svg]:size-4">
        <span aria-hidden="true">{icon}</span>{label}
      </button>
    </li>
  )
}

/**
 * The supplier's own profile (UI_UX_GUIDELINES §11.1): a preview of the public profile with
 * Behance-style edit controls. Every change saves through the existing profile endpoints.
 */
export function SupplierProfilePage({ slug, tab }: { slug?: string; tab?: string }) {
  const { active } = useActiveBusiness()
  const TabPage = tab ? TAB_PAGES[tab] : undefined
  const outlet = TabPage ? <Suspense fallback={<SkeletonPanel label="Loading…" lines={4} />}><TabPage /></Suspense> : null
  const { pathname } = usePageUrl()
  // The title names the open tab; the tab pages set none.
  const tabName = tab === 'photos' ? 'Photos' : tab && TABS.find((entry) => entry.path === `/${tab}`)?.label
  usePageTitle([tabName, active?.name ?? 'Business profile'].filter(Boolean).join(' · '))
  const business = useBusiness(active?.id)
  const entitlements = useEntitlements(active?.id)
  const portfolio = useQuery({
    queryKey: portfolioKey(active?.id ?? ''),
    queryFn: () => getPortfolio(active!.id),
    enabled: !!active,
    refetchInterval: (query) => !outlet && pollWhileProcessing(query.state.data),
  })
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, staleTime: 300_000 })
  const eventTypes = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes, staleTime: 300_000 })
  const places = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, staleTime: 300_000 })
  // Tab badges; the same cached counts as the dashboard's next steps. A failed count just shows no badge.
  const newCounts = useNewCounts(active?.id)
  const badge: Record<string, number | undefined> = { Inquiries: waiting(newCounts.inquiries.data), Leads: waiting(newCounts.leads.data) }
  // "?edit=contact" opens the edit dialog at a section, so other tabs can link to what is missing.
  const [params, setParams] = useSearchParams()
  const [chosenSection, setEditAt] = useState<string | null>(null)
  const editAt = chosenSection ?? params.get('edit')
  const [unsaved] = useState(() => new Set<string>())
  // The details of a category load on their own; the dialog waits for them when it opens there or below, or they would push that section away.
  const startsAtDetails = !!active && (!!editAt?.startsWith('attributes-') || editAt === 'service-areas' || editAt === 'event-types')
  const details = useQuery({ queryKey: attributesKey(active?.id ?? ''), queryFn: () => getAttributes(active!.id), enabled: startsAtDetails })
  const waitsForDetails = startsAtDetails && !details.isFetched
  const closeEdit = () => {
    if (unsaved.size > 0 && !confirmDiscard()) return
    setEditAt(null)
    if (params.has('edit')) setParams({}, { replace: true })
  }
  const { isPending: meLoading } = useMe()
  // The share card dialog: for one work, or for the whole profile (no photo).
  const [sharing, setSharing] = useState<{ photo?: string } | null>(null)

  // Start at the section the supplier asked for, not in Business name, where the first key would replace the name.
  const startAtSection = (event: Event) => {
    event.preventDefault()
    const heading = document.getElementById(`${editAt}-heading`)
    if (!heading) return (event.currentTarget as HTMLElement).focus()
    heading.tabIndex = -1
    // Focused only to move the reader there; it is not interactive, so no focus box. scroll-mt keeps it below the sticky header.
    heading.classList.add('outline-none', 'scroll-mt-28')
    heading.focus({ preventScroll: true })
    heading.scrollIntoView?.({ block: 'start' })
  }

  // Keep the URL on the business slug (e.g. /supplier/my-business), including after a business switch.
  const wrongSlug = active && slug !== active.slug ? active.slug : null
  useEffect(() => {
    if (wrongSlug) router.visit(`/supplier/${wrongSlug}`, { replace: true })
  }, [wrongSlug])

  const loading = <SkeletonProfile label="Loading your business profile…" compact={!!outlet} />
  if (!active) return meLoading ? loading : <AddBusiness />
  if (wrongSlug) return loading

  const failed = [business, categories, eventTypes, places].find((q) => q.isError && !q.data)
  // A tab still works on its own when the profile header cannot load.
  if (failed && outlet) return <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">{outlet}</div>
  if (failed)
    return (
      <div className="px-4 py-8 sm:px-6">
        <FormAlert error={toApiError(failed.error)} onRetry={() => void failed.refetch()} />
      </div>
    )
  if (!business.data || !categories.data || !eventTypes.data || !places.data)
    return loading

  const data: Business = business.data
  const plan = entitlements.data?.plan
  const edit = (anchor: string) => setEditAt(anchor)
  const main = data.categories.find((c) => c.is_primary) ?? data.categories[0]
  const web = data.website_url
  const items = portfolio.data ?? []
  const published = data.status === 'published'
  // The server refuses every change, so do not offer any (OfflineBanner and the view-only note say why).
  const locked = data.status === 'suspended' || !!active.read_only
  // Until it is submitted the Go live card holds every step, so no other list or card asks for more.
  const goingLive = canSubmitForReview(data.status)
  // These tabs only hold forms and edit buttons, so they are switched off as a whole.
  const TabBox = locked && (tab === 'photos' || tab === 'services') ? 'fieldset' : 'div'
  // The empty Work state has its own primary "Add photos"; keep one primary button on screen.
  const noPhotos = !outlet && portfolio.isSuccess && items.length === 0

  const side = (
    <>
      {data.verification_status === 'verified' && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-success">
          <BadgeCheckIcon aria-hidden="true" className="size-4" /> Verified business
        </p>
      )}
      <p className="mt-2 text-sm text-muted-foreground">{businessStatusLabel(data.status)}</p>
      {data.status === 'rejected' && data.decisions.some((decision) => decision.type === 'business_rejected') && <Link href={`/supplier/${data.slug}/dashboard`} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-strong underline">See the reason</Link>}
      <ul className="mt-5 grid gap-1">
        {data.tagline ? <InfoRow icon={<QuoteIcon />}>{data.tagline}</InfoRow> : !locked && <AddRow icon={<PlusIcon />} label="Add tagline" onClick={() => edit('details')} />}
        {main ? <InfoRow icon={<TagIcon />}>{main.name}</InfoRow> : !locked && <AddRow icon={<TagIcon />} label="Add main category" onClick={() => edit('categories')} />}
        {data.base_location ? (
          <InfoRow icon={<MapPinIcon />}>{data.base_location.name}</InfoRow>
        ) : !locked && (
          <AddRow icon={<MapPinIcon />} label="Add base location" onClick={() => edit('contact')} />
        )}
        {data.service_areas.length ? (
          <InfoRow icon={<NavigationArrowIcon />}>
            Serves {data.service_areas.filter((a) => !a.hidden_by_plan).map((a) => a.name).join(', ')}
            {data.service_areas.some((a) => a.hidden_by_plan) && (
              <span className="block text-muted-foreground">Hidden by your plan: {data.service_areas.filter((a) => a.hidden_by_plan).map((a) => a.name).join(', ')}</span>
            )}
          </InfoRow>
        ) : !locked && (
          <AddRow icon={<NavigationArrowIcon />} label="Add service areas" onClick={() => edit('service-areas')} />
        )}
        {data.facebook_url ? (
          <InfoRow icon={<ChatIcon />}><OutLink url={data.facebook_url} /></InfoRow>
        ) : !locked && data.role === 'owner' && ( // BR-030
          <AddRow icon={<ChatIcon />} label="Add Facebook link (required)" onClick={() => edit('contact')} />
        )}
        {web ? (
          <InfoRow icon={<GlobeIcon />}><OutLink url={web} /></InfoRow>
        ) : !locked && data.role === 'owner' && (
          <AddRow icon={<GlobeIcon />} label="Add website" onClick={() => edit('contact')} />
        )}
      </ul>
      <div className="mt-6 grid gap-3 empty:hidden">
        {!locked && <Button size="lg" variant={noPhotos ? 'outline' : 'default'} className="w-full" onClick={() => edit('details')}>Edit profile info</Button>}
        {published && (
          <>
            <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => setSharing({})}><ShareIcon aria-hidden="true" /> Share profile</Button>
            <Button asChild variant="outline" size="lg" className="w-full">
              <Link href={`/suppliers/${data.slug}`}>View public profile</Link>
            </Button>
          </>
        )}
      </div>
      {!locked && !goingLive && data.verification_status !== 'verified' && data.verification_status !== 'pending' && (
        <section aria-labelledby="verify-card" className="mt-6 rounded-lg border border-border p-5">
          <ShieldCheckIcon aria-hidden="true" className="size-8 text-brand" />
          <h2 id="verify-card" className="mt-3 font-semibold">Get the Verified badge</h2>
          <p className="mt-1 text-sm text-muted-foreground">Show customers your business is real. An admin reviews your documents.</p>
          {data.role === 'owner' ? (
            <Button asChild variant="outline" size="lg" className="mt-4 w-full">
              <Link href={`/supplier/${data.slug}/verification`}>{data.verification_status === 'not_submitted' ? 'Start verification' : 'Send more proof'}</Link>
            </Button>
          ) : <p className="mt-3 text-sm">Only the owner can send documents.</p>}
        </section>
      )}
      <div className="mt-6"><BusinessSwitcher /></div>
    </>
  )

  return (
    <>
      <OfflineBanner business={data} onDashboard={tab === 'dashboard'} />
      <ProfileLayout
        name={data.name}
        compact={!!outlet}
        bannerUrl={data.cover?.url}
        bannerAction={outlet || locked ? undefined :
          <button type="button" onClick={() => edit('logo')} className="flex items-center gap-3 rounded-full bg-foreground/90 px-5 py-3 text-left text-white hover:bg-foreground">
            <ImagePlusIcon aria-hidden="true" className="size-5 shrink-0" />
            <span>
              <span className="block text-sm font-semibold">{data.cover?.url ? 'Change cover photo' : 'Upload a cover photo'}</span>
              <span className="block text-xs text-white/80">Best at 3200 × 600 px</span>
            </span>
          </button>
        }
        avatarUrl={data.logo?.url}
        avatarAction={locked ? undefined :
          <button type="button" onClick={() => edit('logo')} aria-label="Change logo" className="flex size-10 items-center justify-center rounded-full border-2 border-white bg-primary text-white hover:bg-brand-hover">
            <CameraIcon aria-hidden="true" className="size-5" />
          </button>
        }
        side={<>{plan && <PlanBadge plan={plan} />}{outlet ? <div className="hidden lg:block">{side}</div> : side}</>}
      >
        <ProfileNav label="Your profile">
          {/* The open tab always shows, so a link to a hidden one still says where you are. */}
          {TABS.filter((entry) => !isStarting(data.status) || entry.start || (!!tab && entry.path === `/${tab}`)).map((tab) =>
            tab.divider ? (
              <span key={tab.label} aria-hidden="true" className="my-3 hidden w-px shrink-0 bg-border sm:block" />
            ) : (() => {
              const href = `/supplier/${data.slug}${tab.path}`
              const count = badge[tab.label] ?? 0
              const page = pathname === href
              // Manage photos belongs to Work.
              const active = page || (tab.label === 'Work' && pathname.endsWith('/photos'))
              return (
                <Link key={tab.label} href={href} aria-current={page ? 'page' : active || undefined} aria-label={count > 0 ? `${tab.label}, ${count} new` : undefined} className={tabClass(active)}>
                  {tab.label}
                  {count > 0 && <span aria-hidden="true" className="ml-1.5 rounded-full bg-primary px-1.5 text-xs font-semibold text-white tabular-nums">{count > 99 ? '99+' : count}</span>}
                </Link>
              )
            })(),
          )}
        </ProfileNav>

        {outlet ? (
          // Tab pages keep their own layout; drop their page padding inside the profile column.
          <TabBox {...(TabBox === 'fieldset' && { disabled: true })} className="min-w-0 pt-6 [&>div]:mx-0 [&>div]:max-w-none [&>div]:px-0 [&>div]:py-0 sm:[&>div]:px-0">{outlet}</TabBox>
        ) : (
        <section className="pt-6">
            {/* Publishing lives with the work, not only in Verification (audit 2026-12-24 §2). */}
            <div className="mb-6 empty:hidden"><PublishCard business={data} variant={noPhotos ? 'outline' : undefined} /></div>
            <h2 className="sr-only">Your portfolio</h2>
            {portfolio.isPending ? (
              <SkeletonPhotos label="Loading your photos…" />
            ) : !portfolio.data ? (
              <FormAlert error={toApiError(portfolio.error)} onRetry={() => void portfolio.refetch()} />
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-muted/50 px-6 py-20 text-center">
                <UploadIcon aria-hidden="true" className="size-12 text-brand" />
                <h3 className="mt-4 text-xl font-semibold">Upload your first photos</h3>
                <p className="mt-2 max-w-md text-muted-foreground">Show your best event work. Customers choose suppliers by their photos.</p>
                {!locked && <Button size="lg" className="mt-6" onClick={() => router.visit(`/supplier/${data.slug}/photos`)}>Add photos</Button>}
              </div>
            ) : (
              <>
                {!locked && (
                  <div className="mb-5 flex justify-end">
                    <Button asChild variant="outline" size="lg"><Link href={`/supplier/${data.slug}/photos`}>Add or manage photos</Link></Button>
                  </div>
                )}
                <Masonry>
                  {items.map((item) => {
                    const image = item.image.card ?? item.image.thumb
                    return image ? (
                      <div key={item.id} className="group relative overflow-hidden rounded bg-muted">
                        <FadeImage key={image.url} src={image.url} width={image.width} height={image.height} alt={item.alt_text ?? item.caption ?? ''} loading="lazy" className="h-auto w-full group-hover:scale-[1.02]" />
                        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-200 ease-out group-hover:bg-black/15 motion-reduce:transition-none" />
                        {published && isPublicPhoto(item) && (
                          <button type="button" aria-label={`Share ${item.caption || 'this work'}`} onClick={() => setSharing({ photo: item.id })} className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                            <ShareIcon aria-hidden="true" className="size-5" />
                          </button>
                        )}
                      </div>
                    ) : item.type === 'video_link' && item.moderation_status !== 'removed' ? (
                      <p key={item.id} className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded bg-foreground px-3 text-center text-sm text-white">
                        <PlayIcon aria-hidden="true" className="size-8" />
                        <span className="line-clamp-2">{item.caption || <><span className="capitalize">{item.video?.provider}</span> video</>}</span>
                      </p>
                    ) : (
                      <p key={item.id} className="flex aspect-[4/3] items-center justify-center rounded bg-muted text-sm text-muted-foreground">
                        {item.moderation_status === 'removed' ? 'Removed by foreventsPh' : item.processing_status === 'failed' ? 'Could not process' : 'Processing…'}
                      </p>
                    )
                  })}
                </Masonry>
              </>
            )}
          </section>
        )}
      </ProfileLayout>

      {/* Only on the profile itself: over a work tab it would cover the forms and buttons (the Dashboard lists the next steps). */}
      {!outlet && !locked && !goingLive && <div className="px-4 pb-8 empty:hidden sm:px-6 lg:p-0"><ProfileChecklist
        completeness={{ ...data.completeness, missing: missingItems(data) }}
        onItem={(key) => {
          const to = missingItemTab(data, key)
          if (to.startsWith('?edit=')) edit(to.slice(6))
          else router.visit(`/supplier/${data.slug}${to}`)
        }}
      /></div>}

      {sharing && <ShareCardDialog slug={data.slug} photo={sharing.photo} onClose={() => setSharing(null)} />}

      <Dialog open={editAt === 'logo'} onOpenChange={(open) => !open && closeEdit()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Logo and cover photo</DialogTitle>
            <DialogDescription>Your logo shows in the circle; the cover photo is the wide banner.</DialogDescription>
          </DialogHeader>
          <ImagesSection business={data} />
        </DialogContent>
      </Dialog>

      <Dialog open={editAt !== null && editAt !== 'logo' && !waitsForDetails} onOpenChange={(open) => !open && closeEdit()}>
        <DialogContent showCloseButton={false} className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl" onOpenAutoFocus={startAtSection}>
          <UnsavedContext value={unsaved}>
          {/* Sticky, so the title and Close stay reachable when the dialog opens scrolled to a section. */}
          <DialogHeader className="sticky -top-4 z-10 -mx-4 -mt-4 flex-row items-start gap-2 border-b border-border bg-popover px-4 pt-4 pb-3">
            <div className="grid min-w-0 flex-1 gap-2">
              <DialogTitle>Edit profile info</DialogTitle>
              <DialogDescription>Changes save per section. {data.status === 'published' ? 'Customers see them right away.' : 'Customers see your profile after it is reviewed and published.'}</DialogDescription>
            </div>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className="-mt-3 -mr-3 size-11 shrink-0" aria-label="Close"><CloseIcon aria-hidden="true" /></Button>
            </DialogClose>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-6">
            <DetailsSection business={data} />
            <ContactSection business={data} places={places.data} />
            <SelectionSection
              businessId={data.id}
              kind="categories"
              title="Categories"
              description="What you offer. Your main category is shown first on your profile."
              options={categories.data.map((c) => ({ slug: c.slug, label: c.name }))}
              initial={data.categories.map((c) => c.slug)}
              max={MAX_CATEGORIES}
              minOne
              withPrimary
              emptyText="No categories are available yet."
            />
            <AttributesSection business={data} />
            <SelectionSection
              businessId={data.id}
              kind="service-areas"
              title="Service areas"
              description={`Where you take bookings. Choosing a province covers every town in it.${data.service_areas.some((a) => a.hidden_by_plan)
                ? ' You have more places than your plan allows. Customers do not find you in the hidden ones. Untick the places you do not need, and the others take their spot.' : ''}`}
              options={places.data
                .filter((p) => p.type === 'province' || p.type === 'city' || p.type === 'municipality')
                .map((p) => ({
                  slug: p.slug, label: p.name,
                  hint: [p.type === 'province' ? 'whole province' : p.parent?.name, data.service_areas.some((a) => a.slug === p.slug && a.hidden_by_plan) && 'hidden by your plan'].filter(Boolean).join(' · '),
                }))}
              initial={data.service_areas.map((a) => a.slug)}
              max={entitlements.data?.limits.service_areas.max ?? null}
              maxReason={entitlements.data?.plan.name ? `${entitlements.data.plan.name} plan limit` : undefined}
              minOne
              emptyText="No places are open yet. foreventsPh starts in City of Kabankalan; places are added as we expand."
            />
            <SelectionSection
              businessId={data.id}
              kind="event-types"
              title="Events you serve"
              description="Helps customers planning a specific event find you."
              options={eventTypes.data.map((e) => ({ slug: e.slug, label: e.name }))}
              initial={data.event_types.map((e) => e.slug)}
              max={null}
              emptyText="No event types are available yet."
            />
            <DeleteBusinessSection business={data} />
          </div>
          </UnsavedContext>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default SupplierProfilePage

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChatIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, FlagIcon, ImagesIcon, LinkIcon, ShareIcon, ThumbsUpIcon } from 'dafyn'
import { useEffect, useRef, useState } from 'react'
import { Link, router } from '@inertiajs/react'
import { useBackToClose } from '@/hooks/use-back-to-close'
import { AlbumGrid } from '@/components/public/album-grid'
import { AddToPlanButton } from '@/components/planner/add-to-plan-button'
import { MoreLikeThis } from '@/components/public/more-like-this'
import { FadeImage } from '@/components/public/fade-image'
import { ReportDialog } from '@/components/public/report-dialog'
import { SaveButton } from '@/components/public/save-button'
import { SupplierInquiryDialog } from '@/components/public/on-demand'
import { useMe } from '@/hooks/use-me'
import { compactCount } from '@/lib/format/count'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { recordView, rememberAppreciation, setAppreciated } from '@/lib/public/appreciations'
import { copyToClipboard, shareLink, supplierShareUrl } from '@/lib/public/share'
import { discoveryKeys, getSupplier, type PublicSupplier } from '@/lib/public/discovery'

export type ViewerPhoto = {
  id?: string
  url: string
  /** Processed variants as an HTML srcset (WP-2.3a); the browser picks the size it needs. */
  srcset?: string | null
  width?: number | null
  height?: number | null
  alt: string
  caption: string | null
  // Real counts (WP-2.3); photos without them start at 0, not appreciated.
  appreciations?: number
  appreciated?: boolean
  /** Its visible album: appreciated as a whole, once per person (owner 2026-12-30). */
  album?: string
  supplier: { slug: string; name: string; category: string | null }
  /** A video link item (WP-2.10): played in an embed when shown here; `url` is then unused. */
  video?: { provider: string; embed_url: string } | null
}

type Appreciation = { count: number; on: boolean }
type FeedLike = { data: { id: string; album?: { id?: string } | null; appreciations: number; appreciated: boolean }[] }

// Keep the feed cards' counts in step with the viewer: infinite feed pages and single preview pages.
function patchFeed(old: unknown, isSame: (item: FeedLike['data'][number]) => boolean, next: Appreciation): unknown {
  const patchPage = (page: FeedLike) => ({ ...page, data: page.data.map((item) => (isSame(item) ? { ...item, appreciations: next.count, appreciated: next.on } : item)) })
  if (old && typeof old === 'object' && 'pages' in old) return { ...old, pages: (old as { pages: FeedLike[] }).pages.map(patchPage) }
  if (old && typeof old === 'object' && 'data' in old) return patchPage(old as FeedLike)
  return old
}

// Press feedback: round buttons shrink slightly for 100 ms (MOTION_DESIGN_GUIDELINES §3).
const railShape = 'flex size-12 items-center justify-center rounded-full transition-[transform,background-color] duration-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const railButton = `${railShape} bg-white text-foreground hover:bg-white/90`
const pill = 'inline-flex h-11 items-center gap-2 rounded-full bg-black/60 px-4 text-sm font-semibold text-white backdrop-blur-sm hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const navButton = 'absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white'

/**
 * Behance-style photo viewer (WP-2.2): supplier on top, More Like This and Copy link over the photo,
 * Message, Save and Share on the side, so visitors act without opening the profile. With `album` it shows all photos
 * at once and scrolls through them, like a Behance project (owner 2026-12-30).
 */
export function PhotoViewer({ photos, index, onIndex, onClose, title, pairs = false, album, inAlbum = false }: {
  photos: ViewerPhoto[]; index: number; onIndex: (index: number) => void; onClose: () => void
  /** Album title (WP-2.10). */ title?: string
  /** Before/after album (WP-2.13): items shown two at a time, odd = before, even = after; `index` is the pair's first item. */ pairs?: boolean
  /** Opened from an album window, which has the buttons: only the photo, its arrows and Close (owner 2026-12-30). */ inAlbum?: boolean
  /** All photos at once. `covered`: a photo is open above it. `plain`: without the links and buttons that need the public profile. */
  album?: { covered: boolean; onOpen?: (index: number) => void; onStep?: (delta: number) => void; plain: boolean }
}) {
  const photo = photos[index]
  // The pair's "after"; an odd trailing item is shown alone. Rail actions stay with the pair's first item.
  const partner = pairs ? photos[index + 1] : undefined
  const stops = album ? 1 : pairs ? Math.ceil(photos.length / 2) : photos.length
  const { slug, name, category } = photo.supplier
  const [moreOpen, setMoreOpen] = useState(false)
  const [inquiryOpen, setInquiryOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [copyNote, setCopyNote] = useState('')
  const me = useMe()
  // The API refuses an inquiry to your own business.
  const own = me.data?.suppliers.some((s) => s.slug === slug) ?? false
  const queryClient = useQueryClient()
  // Kept in the cached feed and profile, so an album window and the photo above it always show the same.
  const appreciation: Appreciation = { count: photo.appreciations ?? 0, on: photo.appreciated ?? false }
  // One view per photo while this viewer is open; the server also de-duplicates per visitor per day.
  const viewed = useRef(new Set<string>())
  useEffect(() => {
    if (album || !photo.id || viewed.current.has(photo.id)) return
    viewed.current.add(photo.id)
    void recordView(photo.id)
  }, [album, photo.id])
  // The full profile carries the Messenger link; on a profile page it is already cached.
  const supplier = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug), enabled: !album?.plain })
  const dialogRef = useRef<HTMLDivElement>(null)
  // The page behind must not scroll; on close, focus goes back to the photo that opened the viewer.
  // Read during the first render, before autoFocus moves focus to Close.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  // Set again when a photo above the album closes, because that one lets the page scroll.
  const covered = album?.covered ?? false
  useEffect(() => {
    if (!covered) document.body.style.overflow = 'hidden'
  }, [covered])
  useEffect(() => () => {
    document.body.style.overflow = ''
  }, [])
  // Restore focus here, not in an effect cleanup: StrictMode's test unmount would steal focus on open.
  const dismiss = () => {
    onClose()
    opener?.focus()
  }
  // The phone's Back button closes the viewer instead of leaving the page.
  const close = useBackToClose(dismiss)
  // Keep Tab inside the viewer (WCAG 2.4.3 / 2.4.11): wrap from the last control to the first and back.
  const trapTab = (e: React.KeyboardEvent) => {
    const focusables = [...(dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])].filter((el) => el.tabIndex >= 0)
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (!first || !last) return
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
  const permalink = `${window.location.origin}/suppliers/${slug}${photo.id ? `#photo-${photo.id}` : ''}`
  const step = (delta: number) => {
    setMoreOpen(false)
    setCopyNote('')
    if (album) {
      album.onStep?.(delta)
      dialogRef.current?.scrollTo?.(0, 0)
      return
    }
    onIndex(pairs ? ((Math.floor(index / 2) + delta + stops) % stops) * 2 : (index + delta + photos.length) % photos.length)
  }
  // Neighbours load in the background, so stepping shows the next photo at once (UX_UI_AUDIT G-2).
  // Once per URL: the viewer re-renders on every swipe move.
  const preloaded = useRef(new Set<string>())
  useEffect(() => {
    if (album) return
    const width = pairs ? 2 : 1
    for (const i of [index - width, index + width, index + width + 1]) {
      const item = photos[(i + photos.length) % photos.length]
      if (!item || item.video || item === photo || preloaded.current.has(item.url)) continue
      preloaded.current.add(item.url)
      const img = new Image()
      img.sizes = IMAGE_SIZES.viewer
      if (item.srcset) img.srcset = item.srcset
      img.src = item.url
    }
  }, [album, index, pairs, photos, photo])
  // Swipe on touch screens (UX_UI_AUDIT G-1): the photo follows the finger sideways; 50 px or more steps.
  // Mostly vertical moves are left to scrolling. Under reduced motion the CSS rule removes the settle.
  const swipe = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null)
  const [dragX, setDragX] = useState(0)
  const touchHandlers = stops > 1 ? {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0]
      swipe.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, horizontal: null } : null
    },
    onTouchMove: (e: React.TouchEvent) => {
      const start = swipe.current
      if (!start) return
      const dx = e.touches[0].clientX - start.x
      const dy = e.touches[0].clientY - start.y
      if (start.horizontal === null && Math.abs(dx) + Math.abs(dy) > 8) start.horizontal = Math.abs(dx) > Math.abs(dy)
      if (start.horizontal) setDragX(dx)
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = swipe.current
      swipe.current = null
      setDragX(0)
      if (!start?.horizontal) return
      const dx = e.changedTouches[0].clientX - start.x
      if (Math.abs(dx) >= 50) step(dx < 0 ? 1 : -1)
    },
    onTouchCancel: () => {
      swipe.current = null
      setDragX(0)
    },
  } : {}
  const position = pairs ? Math.floor(index / 2) + 1 : index + 1
  const copy = async () => setCopyNote((await copyToClipboard(permalink)) ? 'Link copied' : 'Copy failed')
  // Shared apps get the preview page with Open Graph tags; without Web Share the permalink is copied.
  const shareUrl = supplierShareUrl(slug, photo.id)
  // The supplier's logo when it has one; its initial otherwise.
  const logo = supplier.data?.logo_url
  const avatar = logo ? <img src={logo} alt="" className="size-full object-cover" /> : name.charAt(0).toUpperCase()
  const showAppreciation = (next: Appreciation) => {
    const isSame = (item: { id?: string; album?: { id?: string } | null }) => (photo.album ? item.album?.id === photo.album : item.id === photo.id)
    queryClient.setQueriesData({ queryKey: ['public-feed'] }, (old: unknown) => patchFeed(old, isSame, next))
    // The profile page builds its viewer photos from the cached profile; keep it in step too.
    queryClient.setQueryData<PublicSupplier>(discoveryKeys.detail(slug), (old) => old && {
      ...old,
      portfolio: old.portfolio.map((item) => (isSame(item) ? { ...item, appreciations: next.count, appreciated: next.on } : item)),
    })
  }
  const appreciate = async () => {
    const id = photo.id
    if (!id) return
    if (!me.data) {
      // Return to this photo on the profile, which finishes the appreciation.
      rememberAppreciation(id)
      router.visit(`/sign-in?redirect=${encodeURIComponent(`/suppliers/${slug}#photo-${id}`)}`, { replace: true })
      return
    }
    const before = appreciation
    const next = { on: !before.on, count: Math.max(0, before.count + (before.on ? -1 : 1)) }
    showAppreciation(next)
    setCopyNote('')
    try {
      await setAppreciated(id, next.on)
      // A profile that was loading meanwhile may still hold the old count.
      showAppreciation(next)
      if (queryClient.isFetching({ queryKey: discoveryKeys.detail(slug) })) void queryClient.invalidateQueries({ queryKey: discoveryKeys.detail(slug) })
    } catch {
      showAppreciation(before)
      setCopyNote('Appreciation not saved. Try again.')
    }
  }
  const appreciateLabel = appreciation.on ? `Appreciated, ${appreciation.count}` : appreciation.count > 0 ? `Appreciate, ${appreciation.count}` : 'Appreciate'
  const share = async () => {
    const note = await shareLink(`${name} on foreventsPh`, shareUrl, permalink)
    if (note) setCopyNote(note)
  }

  const height = moreOpen ? 'max-h-[48vh]' : 'max-h-[78vh]'
  const media = (item: ViewerPhoto, half: boolean) => item.video ? (
    // Mounted only while this item is shown; no third-party request before that (UI_UX §19).
    <iframe
      key={item.video.embed_url}
      src={item.video.embed_url}
      title={item.caption ? `Video: ${item.caption}` : `Video by ${name}`}
      loading="lazy"
      allow="encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      className={`${height} block aspect-video ${half ? 'w-[min(92vw,36rem)]' : 'w-[min(92vw,72rem)]'} border-0 bg-black`}
    />
  ) : (
    <FadeImage
      key={item.url}
      failedClassName={half ? 'w-[min(92vw,36rem)]' : 'w-[min(92vw,48rem)]'}
      src={item.url}
      srcSet={item.srcset ?? undefined}
      sizes={IMAGE_SIZES.viewer}
      alt={item.alt}
      width={item.width ?? undefined}
      height={item.height ?? undefined}
      decoding="async"
      className={`${half ? (moreOpen ? 'max-h-[40vh]' : 'max-h-[70vh]') : height} block h-auto w-auto max-w-full object-contain ${half ? 'lg:max-w-[36rem]' : 'lg:max-w-6xl'}`}
    />
  )

  const reportLabel = photo.video ? 'Report this video' : 'Report this photo'
  const moreId = album ? 'more-like-this-album' : 'more-like-this'
  const more = moreOpen && category && (
    <section id={moreId} aria-label="More Like This" className="w-full max-w-6xl">
      <h2 className="mb-2 text-sm font-semibold">More Like This</h2>
      <MoreLikeThis category={category} excludeSlug={slug} />
    </section>
  )
  const tools = (
    // Over the photo from `lg`; outside it on smaller screens, so the photo is seen whole (UX_UI_AUDIT G-5).
    <div role="group" aria-label="Photo actions" className={`${album ? 'mb-3' : 'mt-3'} flex flex-wrap justify-center gap-2 lg:absolute lg:top-3 lg:left-3 lg:my-0 lg:justify-start`}>
      {category && (
        <button type="button" className={pill} aria-expanded={moreOpen} aria-controls={moreId} onClick={() => setMoreOpen((open) => !open)}>
          <ImagesIcon aria-hidden="true" className="size-4" /> More Like This
        </button>
      )}
      <button type="button" className={pill} onClick={() => void copy()}>
        <LinkIcon aria-hidden="true" className="size-4" /> Copy link
      </button>
      {/* Always mounted so screen readers announce the text when it changes. */}
      <span role="status" className={copyNote ? `${pill} pointer-events-none` : 'sr-only'}>{copyNote}</span>
    </div>
  )
  const stepButton = 'flex min-w-14 flex-col items-center gap-1 rounded text-xs font-semibold focus-visible:outline-2 focus-visible:outline-white lg:fixed lg:bottom-6'
  const stepIcon = 'flex size-11 items-center justify-center rounded-full bg-white/20'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={album ? `All photos in ${title}` : title ? `${title} by ${name}` : `${photo.video ? 'Video' : 'Photo'} by ${name}`}
      tabIndex={-1}
      ref={dialogRef}
      // 70% black keeps white text readable even over a blurred white page (owner 2026-12-30: blurred, not solid black).
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-black/70 text-white outline-none backdrop-blur-xl animate-in fade-in-0 duration-150"
      onClick={(e) => {
        if (album && e.target instanceof HTMLElement && (e.target === e.currentTarget || 'backdrop' in e.target.dataset)) close()
      }}
      onKeyDown={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return // from a dialog opened over the viewer
        if (e.key === 'Tab') trapTab(e)
        if (e.key === 'Escape') close()
        if (e.key === 'ArrowRight' && (stops > 1 || album?.onStep)) step(1)
        if (e.key === 'ArrowLeft' && (stops > 1 || album?.onStep)) step(-1)
      }}
    >
      <header className="flex items-center gap-3 px-4 py-3 sm:px-6">
        {!album?.plain && (
          <Link replace href={`/suppliers/${slug}`} aria-hidden="true" tabIndex={-1} className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white font-bold text-foreground">
            {avatar}
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold">{title || photo.caption || name}</h2>
          <p className="truncate text-sm text-white/80">
            {album?.plain ? name : <Link replace href={`/suppliers/${slug}`} className="font-semibold text-white hover:underline">{name}</Link>}
            {album && <span>{` · ${photos.length} ${photos.length === 1 ? 'item' : 'items'}`}</span>}
            {stops > 1 && <span aria-live="polite"> · {position} of {stops}</span>}
          </p>
        </div>
        <button type="button" autoFocus aria-label="Close" onClick={close} className={`${railButton} size-11`}>
          <CloseIcon aria-hidden="true" />
        </button>
      </header>

      {/* Photo and actions sit side by side and are centred together, as on Behance. */}
      <div data-backdrop className={`flex flex-1 flex-col gap-4 px-4 sm:px-6 lg:flex-row lg:items-start lg:justify-center lg:gap-6 ${album ? 'lg:pb-6 lg:pl-24' : 'pb-6'}`}>
        {album && (
          <div className="flex w-full min-w-0 max-w-[90rem] flex-col gap-4 lg:flex-1">
            {more}
            <div className="relative">
              {!album.plain && tools}
              <AlbumGrid photos={photos} name={name} onOpen={album.onOpen} />
            </div>
            {album.onStep && (
              <div className="flex justify-between lg:contents">
                <button type="button" aria-label="Previous album" onClick={() => step(-1)} className={`${stepButton} lg:left-5`}>
                  <span className={stepIcon}><ChevronLeftIcon aria-hidden="true" /></span>
                  <span aria-hidden="true">Previous</span>
                </button>
                <button type="button" aria-label="Next album" onClick={() => step(1)} className={`${stepButton} lg:right-9`}>
                  <span className={stepIcon}><ChevronRightIcon aria-hidden="true" /></span>
                  <span aria-hidden="true">Next</span>
                </button>
              </div>
            )}
          </div>
        )}
        {!album && <div className="relative flex min-w-0 flex-col items-center gap-4">
          <div
            className={`relative w-fit max-w-full touch-pan-y overflow-hidden rounded ${dragX ? '' : 'transition-transform duration-200 ease-out'}`}
            style={dragX ? { transform: `translateX(${dragX}px)` } : undefined}
            {...touchHandlers}
          >
            {pairs && partner ? (
              // Side by side on desktop, stacked on phones (§7 before/after).
              <div className="flex flex-col gap-3 lg:flex-row">
                <figure className="relative">
                  {media(photo, true)}
                  <figcaption className="mt-1 text-center text-sm font-semibold">Before</figcaption>
                </figure>
                <figure className="relative">
                  {media(partner, true)}
                  <figcaption className="mt-1 text-center text-sm font-semibold">After</figcaption>
                </figure>
              </div>
            ) : media(photo, false)}
            {!inAlbum && tools}
            {stops > 1 && (
              <>
                <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className={`${navButton} left-3`}>
                  <ChevronLeftIcon aria-hidden="true" />
                </button>
                <button type="button" aria-label="Next photo" onClick={() => step(1)} className={`${navButton} right-3`}>
                  <ChevronRightIcon aria-hidden="true" />
                </button>
              </>
            )}
          </div>
          {title && photo.caption && <p className="max-w-6xl text-sm text-white/85">{photo.caption}</p>}
          {inAlbum && photo.id && (
            <button type="button" aria-label={reportLabel} onClick={() => setReportOpen(true)} className="min-h-11 rounded px-3 text-xs text-white/80 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-white">Report</button>
          )}
          {more}
        </div>}

        {/* Beside a long album the buttons stay on screen: at the bottom on phones, at the right from `lg`. */}
        {!album?.plain && !inAlbum && <div role="group" aria-label="Supplier actions" className={`grid justify-items-center gap-y-4 sm:flex sm:justify-center sm:gap-5 lg:sticky lg:top-6 lg:w-20 lg:flex-col lg:items-center ${album ? 'sticky bottom-0 z-10 -mx-4 grid-cols-5 bg-black/75 px-2 backdrop-blur-md pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:-mx-6 lg:bottom-auto lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none' : 'grid-cols-4'}`}>
          <div className="flex flex-col items-center gap-1 text-xs font-semibold">
            <Link replace href={`/suppliers/${slug}`} aria-label={`View ${name}`} className={`${railButton} overflow-hidden font-bold`}>
              {avatar}
            </Link>
            <span aria-hidden="true">Profile</span>
          </div>
          {photo.id && (
            <div className="flex flex-col items-center gap-1 text-xs font-semibold">
              <button type="button" aria-pressed={appreciation.on} aria-label={appreciateLabel} onClick={() => void appreciate()} className={appreciation.on ? `${railShape} bg-brand text-white hover:bg-brand/90` : railButton}>
                <ThumbsUpIcon aria-hidden="true" variant={appreciation.on ? 'solid' : 'line'} />
              </button>
              <span aria-hidden="true">{appreciation.count > 0 ? compactCount(appreciation.count) : 'Appreciate'}</span>
            </div>
          )}
          {supplier.data?.contact.messenger_url && !me.isLoading && !own && (
            <div className="flex flex-col items-center gap-1 text-xs font-semibold">
              <button type="button" aria-label="Message" onClick={() => setInquiryOpen(true)} className={railButton}>
                <ChatIcon aria-hidden="true" />
              </button>
              <span aria-hidden="true">Message</span>
            </div>
          )}
          <SaveButton slug={slug} variant="rail" onNote={setCopyNote} />
          {!album && photo.id && !photo.video && <AddToPlanButton target={{ supplier: { slug, name }, photo: photo.id }} variant="rail" />}
          <div className="flex flex-col items-center gap-1 text-xs font-semibold">
            <button type="button" aria-label="Share" onClick={() => void share()} className={railButton}>
              <ShareIcon aria-hidden="true" />
            </button>
            <span aria-hidden="true">Share</span>
          </div>
          {!album && photo.id && (
            <div className="flex flex-col items-center gap-1 text-xs font-semibold">
              <button type="button" aria-label={reportLabel} onClick={() => setReportOpen(true)} className={railButton}>
                <FlagIcon aria-hidden="true" />
              </button>
              <span aria-hidden="true">Report</span>
            </div>
          )}
        </div>}
      </div>
      {/* Radix Dialog returns focus to Message when it closes. */}
      {inquiryOpen && supplier.data && <SupplierInquiryDialog supplier={supplier.data} onClose={() => setInquiryOpen(false)} />}
      {reportOpen && photo.id && <ReportDialog target={{ type: 'portfolio_item', id: photo.id }} subject={photo.video ? 'this video' : 'this photo'} onClose={() => setReportOpen(false)} />}
    </div>
  )
}

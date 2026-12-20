import { useQuery } from '@tanstack/react-query'
import { ChatIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, ImagesIcon, LinkIcon, ShareIcon } from 'dafyn'
import { useState } from 'react'
import { Link } from 'react-router'
import { MoreLikeThis } from '@/components/public/more-like-this'
import { SaveButton } from '@/components/public/save-button'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import { Button } from '@/components/ui/button'
import { discoveryKeys, getSupplier } from '@/lib/public/discovery'

export type ViewerPhoto = {
  id?: string
  url: string
  alt: string
  caption: string | null
  supplier: { slug: string; name: string; category: string | null }
}

const railButton = 'flex size-12 items-center justify-center rounded-full bg-white text-foreground hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const topButton = 'h-10 gap-2 border-transparent bg-black/55 px-4 text-white hover:bg-black/70 hover:text-white'

/**
 * Behance-style photo viewer (WP-2.2): supplier on top, More Like This and Copy link over the photo,
 * Message, Save and Share on the side, so visitors act without opening the profile.
 */
export function PhotoViewer({ photos, index, onIndex, onClose }: { photos: ViewerPhoto[]; index: number; onIndex: (index: number) => void; onClose: () => void }) {
  const photo = photos[index]
  const { slug, name, category } = photo.supplier
  const [moreOpen, setMoreOpen] = useState(false)
  const [inquiryOpen, setInquiryOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  // The full profile carries the Messenger link; on a profile page it is already cached.
  const supplier = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug) })
  const permalink = `${window.location.origin}/suppliers/${slug}${photo.id ? `#photo-${photo.id}` : ''}`
  const step = (delta: number) => {
    setMoreOpen(false)
    setCopied(false)
    onIndex((index + delta + photos.length) % photos.length)
  }
  const copy = async () => {
    await navigator.clipboard?.writeText(permalink)
    setCopied(true)
  }
  const share = async () => {
    if (navigator.share) await navigator.share({ title: `${name} on foreventsPh`, url: permalink }).catch(() => undefined)
    else await copy()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo by ${name}`}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white"
      onKeyDown={(e) => {
        if (inquiryOpen) return
        if (e.key === 'Escape') onClose()
        if (e.key === 'ArrowRight' && photos.length > 1) step(1)
        if (e.key === 'ArrowLeft' && photos.length > 1) step(-1)
      }}
    >
      <header className="flex items-center gap-3 px-4 py-3">
        <Link to={`/suppliers/${slug}`} aria-hidden="true" tabIndex={-1} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white font-bold text-foreground">
          {name.charAt(0).toUpperCase()}
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/suppliers/${slug}`} className="block truncate font-semibold hover:underline">{name}</Link>
          {photo.caption && <p className="truncate text-sm text-white/75">{photo.caption}</p>}
        </div>
        <Button autoFocus variant="outline" className="h-11 gap-2" onClick={onClose}>
          <CloseIcon aria-hidden="true" /> Close
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4 lg:flex-row">
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
          <div role="toolbar" aria-label="Photo actions" className="flex flex-wrap gap-2 self-start">
            {category && (
              <Button variant="outline" className={topButton} aria-expanded={moreOpen} aria-controls="more-like-this" onClick={() => setMoreOpen((open) => !open)}>
                <ImagesIcon aria-hidden="true" /> More Like This
              </Button>
            )}
            <Button variant="outline" className={topButton} onClick={() => void copy()}>
              <LinkIcon aria-hidden="true" /> Copy link
            </Button>
            {copied && <span role="status" className="self-center text-sm">Link copied</span>}
          </div>
          <img src={photo.url} alt={photo.alt} className={`${moreOpen ? 'max-h-[45vh]' : 'max-h-[70vh]'} min-h-0 max-w-full object-contain`} />
          {photos.length > 1 && (
            <>
              <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className={`${railButton} absolute top-1/2 left-0 -translate-y-1/2`}>
                <ChevronLeftIcon aria-hidden="true" />
              </button>
              <button type="button" aria-label="Next photo" onClick={() => step(1)} className={`${railButton} absolute top-1/2 right-0 -translate-y-1/2`}>
                <ChevronRightIcon aria-hidden="true" />
              </button>
            </>
          )}
          {moreOpen && category && (
            <section id="more-like-this" aria-label="More Like This" className="w-full">
              <h2 className="mb-2 text-sm font-semibold">More Like This</h2>
              <MoreLikeThis category={category} excludeSlug={slug} />
            </section>
          )}
        </div>

        <div role="toolbar" aria-label="Supplier actions" className="flex justify-center gap-5 lg:flex-col lg:justify-start lg:pt-12">
          {supplier.data?.contact.messenger_url && (
            <div className="flex flex-col items-center gap-1 text-xs font-semibold">
              <button type="button" aria-label="Message" onClick={() => setInquiryOpen(true)} className={railButton}>
                <ChatIcon aria-hidden="true" />
              </button>
              <span aria-hidden="true">Message</span>
            </div>
          )}
          <SaveButton slug={slug} variant="rail" />
          <div className="flex flex-col items-center gap-1 text-xs font-semibold">
            <button type="button" aria-label="Share" onClick={() => void share()} className={railButton}>
              <ShareIcon aria-hidden="true" />
            </button>
            <span aria-hidden="true">Share</span>
          </div>
        </div>
      </div>
      {inquiryOpen && supplier.data && <SupplierInquiryDialog supplier={supplier.data} onClose={() => setInquiryOpen(false)} />}
    </div>
  )
}

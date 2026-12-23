import { useEffect, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'

/**
 * Phones and tablets: Message stays in reach while scrolling the work (UI_UX_GUIDELINES §6, sticky mobile CTA bar).
 * Shown only between the two in-page Message buttons, so there is never a second one on screen or over the footer.
 */
export function InquiryBar({ name, price, after, before, onMessage }: {
  name: string; price: string | null
  /** The Message button at the top. */ after: RefObject<HTMLElement | null>
  /** Id of the contact section. */ before: string
  onMessage: () => void
}) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const update = () => {
      const top = after.current?.getBoundingClientRect().bottom ?? Infinity
      const contact = document.getElementById(before)?.getBoundingClientRect().top ?? -Infinity
      setVisible(top < 64 && contact > window.innerHeight)
    }
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [after, before])
  if (!visible) return null
  return (
    <div role="region" aria-label="Contact this supplier" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-border bg-white px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-sm sm:px-6 lg:hidden">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{name}</p>
        {price && <p className="truncate text-sm text-muted-foreground">{price}</p>}
      </div>
      <Button type="button" size="lg" onClick={onMessage}>Message</Button>
    </div>
  )
}

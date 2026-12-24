import { BookmarkIcon } from 'dafyn'
import { router } from '@inertiajs/react'
import { Button } from '@/components/ui/button'
import { useFavorites } from '@/hooks/use-favorites'
import { useMe } from '@/hooks/use-me'
import { cn } from '@/lib/utils'

type Variant = 'block' | 'rail'

export const SAVE_FAILED = 'Not saved. Try again.'

/**
 * Save a supplier to the signed-in user's Saved list (WP-2.2). Guests go to sign-in and come back
 * with `?save=1`; the profile then saves once. Hidden on the user's own business. `onNote` gets a short
 * message for the page's status line when saving fails (empty when a new try starts).
 */
export function SaveButton({ slug, variant, onNote, className }: { slug: string; variant: Variant; onNote: (note: string) => void; className?: string }) {
  const me = useMe()
  const { isSaved, toggle } = useFavorites()

  if (me.isLoading || me.data?.suppliers.some((s) => s.slug === slug)) return null

  const saved = isSaved(slug)
  const label = saved ? 'Saved' : 'Save'
  const onClick = (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (!me.data) {
      router.visit(`/sign-in?redirect=${encodeURIComponent(`/suppliers/${slug}?save=1`)}`, { replace: variant === 'rail' }) // the rail sits in the photo viewer, which has its own history entry
      return
    }
    onNote('')
    toggle(slug, () => onNote(saved ? 'Not removed from Saved. Try again.' : SAVE_FAILED))
  }
  const icon = <BookmarkIcon aria-hidden="true" variant={saved ? 'solid' : 'line'} className={cn(saved && 'text-brand-strong')} />

  // Photo viewer side rail: round white button with the label under it (Behance pattern).
  if (variant === 'rail') {
    return (
      <div className={cn('flex flex-col items-center gap-1 text-xs font-semibold', className)}>
        <button
          type="button"
          aria-pressed={saved}
          aria-label={label}
          onClick={onClick}
          className="flex size-12 items-center justify-center rounded-full bg-white text-foreground transition-[transform,background-color] duration-100 hover:bg-white/90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {icon}
        </button>
        <span aria-hidden="true">{label}</span>
      </div>
    )
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      aria-pressed={saved}
      onClick={onClick}
      className={cn('w-full', className)}
    >
      {icon}
      {label}
    </Button>
  )
}

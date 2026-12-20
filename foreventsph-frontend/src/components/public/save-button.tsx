import { HeartIcon } from 'dafyn'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { useFavorites } from '@/hooks/use-favorites'
import { useMe } from '@/hooks/use-me'
import { cn } from '@/lib/utils'

type Variant = 'block' | 'icon' | 'viewer'

/**
 * Save a supplier to the signed-in user's Saved list (WP-2.2). Guests go to sign-in and come back
 * with `?save=1`; the profile then saves once. Hidden on the user's own business.
 */
export function SaveButton({ slug, variant, className }: { slug: string; variant: Variant; className?: string }) {
  const me = useMe()
  const { isSaved, toggle } = useFavorites()
  const navigate = useNavigate()

  if (me.isLoading || me.data?.suppliers.some((s) => s.slug === slug)) return null

  const saved = isSaved(slug)
  const label = saved ? 'Saved' : 'Save'
  const onClick = (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (!me.data) {
      void navigate(`/sign-in?redirect=${encodeURIComponent(`/suppliers/${slug}?save=1`)}`)
      return
    }
    toggle(slug)
  }
  const icon = <HeartIcon variant={saved ? 'solid' : 'line'} className={cn(saved && 'text-brand-strong')} />

  if (variant === 'icon') {
    return (
      <button
        type="button"
        aria-pressed={saved}
        aria-label={label}
        onClick={onClick}
        className={cn('flex size-11 items-center justify-center rounded-full bg-background/95 text-foreground shadow-sm hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2', className)}
      >
        {icon}
      </button>
    )
  }

  return (
    <Button
      type="button"
      variant="outline"
      size={variant === 'block' ? 'lg' : 'default'}
      aria-pressed={saved}
      onClick={onClick}
      className={cn(variant === 'block' && 'w-full', className)}
    >
      {icon}
      {label}
    </Button>
  )
}

import { ImageIcon } from 'dafyn'
import { useState, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * Image that fades in over 200 ms once loaded, and shows a quiet grey block with an icon if it fails
 * (MOTION_DESIGN_GUIDELINES §3, UI_UX_GUIDELINES §19). An image already in the browser cache shows at once.
 * Callers key it by `src` when the source changes, so the fade runs again.
 */
export function FadeImage({ className, failedClassName, alt, onLoad, onError, ...props }: ComponentProps<'img'> & {
  /** Extra classes for the failure block, where the image's own size would collapse it (photo viewer). */
  failedClassName?: string
}) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')
  if (state === 'failed') {
    return (
      <span
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        data-slot="image-failed"
        className={cn(className, 'flex aspect-[4/3] items-center justify-center bg-muted text-muted-foreground', failedClassName)}
      >
        <ImageIcon aria-hidden="true" className="size-6" />
      </span>
    )
  }
  return (
    <img
      {...props}
      alt={alt}
      ref={(img) => {
        if (img?.complete && img.naturalWidth > 0) setState((s) => (s === 'loading' ? 'loaded' : s))
      }}
      onLoad={(event) => {
        setState('loaded')
        onLoad?.(event)
      }}
      onError={(event) => {
        setState('failed')
        onError?.(event)
      }}
      className={cn('transition-[opacity,transform] duration-200 ease-out', state === 'loading' && 'opacity-0', className)}
    />
  )
}

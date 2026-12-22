import { cn } from '@/lib/utils'

/**
 * Text wordmark. Exact brand casing: "foreventsPh".
 * Final logo artwork is pending owner approval (UI_UX_GUIDELINES §1, OD-13).
 */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn('text-lg font-semibold tracking-tight text-foreground', className)}>
      forevents<span className="text-brand-strong">Ph</span>
    </span>
  )
}

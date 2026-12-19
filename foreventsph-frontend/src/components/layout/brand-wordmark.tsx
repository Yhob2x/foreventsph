import { cn } from '@/lib/utils'

/**
 * Text wordmark. Exact brand casing: "foreventsPh".
 * Final logo artwork is pending owner approval (documentation/design.md §1).
 */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn('text-lg font-semibold tracking-tight text-foreground', className)}>
      forevents<span className="text-brand-strong">Ph</span>
    </span>
  )
}

import { cn } from '@/lib/utils'

/**
 * The logo: the F mark and the name. Exact brand casing: "foreventsPh".
 * app.blade.php draws the same thing while the scripts load; change both together.
 */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-lg font-semibold tracking-tight text-foreground', className)}>
      <img src="/logo-mark.svg" alt="" width={100} height={89} className="h-[1.1em] w-auto shrink-0" />
      <span>forevents<span className="text-brand-strong">Ph</span></span>
    </span>
  )
}

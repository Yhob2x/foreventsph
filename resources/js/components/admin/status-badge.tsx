import { cn } from '@/lib/utils'

/** Text first, color second: the word carries the meaning (WCAG 1.4.1). */
export function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
        active ? 'border-primary/40 text-brand-strong' : 'border-border text-muted-foreground',
      )}
    >
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

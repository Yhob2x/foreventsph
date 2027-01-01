import { cn } from '@/lib/utils'

/** The row the tabs stand in; it scrolls sideways on phones. */
export const tabBarClass = 'flex gap-6 overflow-x-auto border-b border-border'

/** Behance-style underlined profile tab. */
export function tabClass(active: boolean) {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center border-b-2 text-base font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:-outline-offset-2',
    active ? 'border-brand text-brand-strong' : 'border-transparent text-muted-foreground hover:text-foreground',
  )
}

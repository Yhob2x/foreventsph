import { cn } from '@/lib/utils'

/** Behance-style underlined profile tab. */
export function tabClass(active: boolean) {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center border-b-2 text-base font-semibold whitespace-nowrap',
    active ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
  )
}

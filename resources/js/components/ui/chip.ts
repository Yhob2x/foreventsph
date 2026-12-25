import { cn } from 'cn'

/** Round filter button (use with `aria-pressed`): teal when chosen, the same on every page (UI_UX_GUIDELINES §2.3). */
export function chipClass(active: boolean) {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 active:translate-y-px',
    active ? 'border-brand bg-brand text-white hover:bg-brand-hover' : 'border-border bg-white hover:border-foreground/40 hover:bg-muted',
  )
}

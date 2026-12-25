import { cn } from '@/lib/utils'

/** Sections of an area (an event plan, the account): a row that scrolls sideways on phones, a side menu from `lg`. Use with `ProfileNav`. */
export const sectionNavClass = 'lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:flex-col lg:gap-0.5 lg:overflow-x-visible lg:overflow-y-auto lg:border-b-0'

export const sectionLinkClass = (active: boolean) => cn(
  'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 text-base font-semibold whitespace-nowrap transition-colors duration-150 lg:rounded-md lg:gap-3 lg:border-b-0 lg:px-3 lg:text-sm',
  active ? 'border-brand text-brand-strong lg:bg-brand-subtle' : 'border-transparent text-muted-foreground hover:text-foreground lg:hover:bg-muted',
)

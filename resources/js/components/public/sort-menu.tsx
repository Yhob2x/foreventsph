import { ChevronDownIcon, SortIcon } from 'dafyn'
import { later } from '@/components/later'
import { cn } from '@/lib/utils'

export type SortMenuProps = { value: string; options: string[][]; onChange: (value: string) => void }

/** One fixed width for both tabs, so the search pill does not jump when switching. */
export const SORT_BUTTON = 'h-11 w-11 shrink-0 justify-center gap-2 rounded-full border-border bg-white px-0 text-sm font-semibold hover:bg-muted data-[size=default]:h-11 sm:ml-auto sm:w-48 sm:justify-between sm:px-4 md:ml-0 [&>svg:last-child]:hidden sm:[&>svg:last-child]:block'

/** The toolbar's Sort menu (SortSelect). A picture of its button stands there until the menu's code is in. */
export const SortMenu = later(
  () => import('@/components/public/sort-select').then((module) => module.SortSelect),
  ({ value, options }: SortMenuProps) => (
    <div aria-hidden="true" className={cn('flex items-center border whitespace-nowrap', SORT_BUTTON)}>
      <SortIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="hidden min-w-0 flex-1 truncate text-left sm:block">{options.find(([option]) => option === value)?.[1]}</span>
      <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
    </div>
  ),
)

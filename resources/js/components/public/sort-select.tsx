import { SortIcon } from 'dafyn'
import { SORT_BUTTON, type SortMenuProps } from '@/components/public/sort-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function SortSelect({ value, options, onChange }: SortMenuProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      {/* Phones: icon only (the feed heading names the order); the label shows from `sm`. */}
      <SelectTrigger aria-label="Sort" className={SORT_BUTTON}>
        <SortIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        <span className="sr-only min-w-0 flex-1 truncate text-left sm:not-sr-only"><SelectValue /></span>
      </SelectTrigger>
      <SelectContent position="popper" align="end" sideOffset={6} className="min-w-52 rounded-xl border border-border bg-white p-1.5 shadow-lg ring-0">
        {options.map(([option, label]) => (
          <SelectItem key={option} value={option} className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold data-[state=checked]:text-brand-strong! data-[state=checked]:**:text-brand-strong! focus:bg-muted">
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

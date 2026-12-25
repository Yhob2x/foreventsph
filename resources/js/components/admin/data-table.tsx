import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type Column = { label: string; align?: 'right'; srOnly?: boolean }

/**
 * Admin table that becomes stacked cards below `md` (UI_UX_GUIDELINES §7). The explicit roles keep
 * the table readable to screen readers when CSS changes its display.
 */
export function DataTable({ caption, columns, children }: { caption: string; columns: Column[]; children: ReactNode }) {
  return (
    <div className="min-w-0 md:overflow-x-auto md:rounded-lg md:border md:border-border">
      <table role="table" className="w-full text-sm max-md:block">
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup" className="bg-muted text-left max-md:sr-only">
          <tr role="row">
            {columns.map((column) => (
              <th key={column.label} role="columnheader" scope="col" className={cn('px-4 py-3 font-medium whitespace-nowrap', column.align === 'right' && 'text-right')}>
                {column.srOnly ? <span className="sr-only">{column.label}</span> : column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-md:grid max-md:gap-3">{children}</tbody>
      </table>
    </div>
  )
}

export function Row({ children }: { children: ReactNode }) {
  return (
    <tr role="row" className="align-middle transition-colors max-md:grid max-md:gap-2 max-md:rounded-lg max-md:border max-md:border-border max-md:p-4 md:border-t md:border-border md:hover:bg-accent/50">
      {children}
    </tr>
  )
}

export function RowHeader({ children }: { children: ReactNode }) {
  return <th role="rowheader" scope="row" className="text-left font-medium max-md:text-base md:px-4 md:py-3">{children}</th>
}

/** `label` names the value on phones, where the header row is not visible. */
export function Cell({ label, align, className, children }: { label: string; align?: 'right'; className?: string; children: ReactNode }) {
  return (
    <td
      role="cell"
      data-label={label}
      className={cn(
        'min-w-0 max-md:flex max-md:justify-between max-md:gap-4 max-md:before:shrink-0 max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)] md:px-4 md:py-3',
        align === 'right' && 'tabular-nums md:text-right',
        className,
      )}
    >
      {children}
    </td>
  )
}

/** Stays in view when a wide table scrolls sideways. */
export function ActionsCell({ children }: { children: ReactNode }) {
  return <td role="cell" className="max-md:pt-2 md:sticky md:right-0 md:bg-background md:px-4 md:py-2"><div className="flex flex-wrap gap-2 md:flex-nowrap md:justify-end">{children}</div></td>
}

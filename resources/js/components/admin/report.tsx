import type { ReactNode } from 'react'
import { NOT_ENOUGH } from '@/components/admin/stat-tile'
import { cn } from '@/lib/utils'

const number = (value: number) => value.toLocaleString('en-PH')
/** "4 of 5" under a share; nothing when there was nothing to divide. */
export const ratioDetail = (ratio: { numerator: number; denominator: number }) => ratio.denominator > 0 ? `${number(ratio.numerator)} of ${number(ratio.denominator)}` : undefined

export function ReportSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-4 border-t border-border pt-6">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** A small table (the keyboard can scroll it), or "Not enough data" when it has no rows. `counts`: the columns that hold numbers, right-aligned like their cells. */
export function ReportTable({ caption, head, counts, rows, empty = NOT_ENOUGH }: { caption: string; head: string[]; counts: readonly string[]; rows: (string | number | ReactNode)[][]; empty?: string }) {
  return (
    <div role="region" aria-label={caption} tabIndex={0} className="h-fit min-w-0 overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-ring">
      <table className="w-full text-sm">
        <caption className="px-4 py-3 text-left font-medium">{caption}</caption>
        <thead className="bg-muted text-left"><tr>{head.map((cell) => <th key={cell} scope="col" className={cn('px-4 py-2 font-medium', counts.includes(cell) && 'text-right')}>{cell}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border hover:bg-accent/50">
              {row.map((cell, j) => <td key={j} className={typeof cell === 'number' ? 'px-4 py-2 text-right tabular-nums' : 'px-4 py-2'}>{typeof cell === 'number' ? number(cell) : cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">{empty}</p>}
    </div>
  )
}

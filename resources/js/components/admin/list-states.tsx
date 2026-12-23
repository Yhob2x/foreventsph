import type { ReactNode } from 'react'
import { InboxIcon } from 'dafyn'
import { Button } from '@/components/ui/button'
import type { PageMeta } from '@/lib/admin/review-api'

/** Skeleton rows; the text is for screen readers. */
export function LoadingRows({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => <div key={i} aria-hidden="true" className="h-16 animate-pulse rounded-lg bg-muted" />)}
    </div>
  )
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-lg border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
      <InboxIcon aria-hidden="true" className="size-6" />
      <p className="max-w-prose">{children}</p>
      {action}
    </div>
  )
}

/** Outcome of the last action. The live region stays mounted so screen readers announce changes. */
export function Notice({ children }: { children: string }) {
  return <p role="status" className={children ? 'rounded-lg border border-success/30 bg-success/5 px-4 py-3 text-sm text-success' : 'sr-only'}>{children}</p>
}

/** Total plus Previous/Next. The buttons show only when there is more than one page. */
export function Pagination({ meta, page, noun, onPage }: { meta: PageMeta; page: number; noun: [one: string, many: string]; onPage: (page: number) => void }) {
  if (meta.total === 0 && page <= 1) return null
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground tabular-nums">{meta.total.toLocaleString('en-PH')} {meta.total === 1 ? noun[0] : noun[1]}</p>
      {(meta.last_page > 1 || page > 1) && (
        <div className="flex items-center gap-3">
          <Button variant="outline" className="h-11 md:h-10" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
          <span className="tabular-nums">Page {page} of {meta.last_page}</span>
          <Button variant="outline" className="h-11 md:h-10" disabled={page >= meta.last_page} onClick={() => onPage(page + 1)}>Next</Button>
        </div>
      )}
    </nav>
  )
}

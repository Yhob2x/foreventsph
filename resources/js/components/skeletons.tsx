import type { ReactNode } from 'react'
import { ActionsCell, Cell, DataTable, Row, RowHeader, type Column } from '@/components/admin/data-table'
import { cn } from '@/lib/utils'

/**
 * Loading shapes in the final layout (UI_UX_GUIDELINES §7, §14; MOTION_DESIGN_GUIDELINES §3), so the page does not
 * jump when data arrives. For the first load only: a refetch keeps what is on screen (see `Updating`).
 */
export function Loading({ label, className, children }: { /** Read by screen readers; the shapes are hidden from them. */ label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" className="min-w-0">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={className}>{children}</div>
    </div>
  )
}

/** Keeps the previous results visible but out of use while a new filter, search or page loads. */
export function Updating({ busy, className, children }: { busy: boolean; className?: string; children: ReactNode }) {
  return (
    <>
      <p role="status" className="sr-only">{busy ? 'Updating…' : ''}</p>
      <div aria-busy={busy} inert={busy} className={cn('min-w-0 transition-opacity duration-150', busy && 'opacity-50', className)}>{children}</div>
    </>
  )
}

const times = (count: number, item: (index: number) => ReactNode) => Array.from({ length: count }, (_, index) => item(index))

const Bar = ({ className }: { className?: string }) => <div className={cn('skeleton rounded', className)} />

/** Lines of small text (20 px each); the last of several is shorter, as in a paragraph. */
export function SkeletonText({ lines = 1, className }: { lines?: number; className?: string }) {
  return <div className={cn('grid', className)}>{times(lines, (i) => <Bar key={i} className={cn('my-1 h-3', lines > 1 && i === lines - 1 ? 'w-3/5' : 'w-full')} />)}</div>
}

export const SkeletonAvatar = ({ className }: { className?: string }) => <Bar className={cn('size-10 shrink-0 rounded-full', className)} />

export const SkeletonButton = ({ className }: { className?: string }) => <Bar className={cn('h-11 w-28 shrink-0 rounded-full', className)} />

/** A picture before its data is known; `FadeImage` covers the picture itself. */
export const SkeletonImage = ({ className }: { className?: string }) => <Bar className={cn('aspect-[4/3] w-full', className)} />

/** One bordered record: title, details, and its button. */
export function SkeletonCard({ lines = 2, action = true }: { lines?: number; action?: boolean }) {
  return (
    <div className="rounded-lg border border-border p-4 sm:p-5">
      <Bar className="my-1 h-4 w-2/5" />
      <SkeletonText lines={lines} className="mt-1.5" />
      {action && <SkeletonButton className="mt-4 h-9" />}
    </div>
  )
}

export function SkeletonCards({ label, count = 3, className, ...card }: { label: string; count?: number; /** Columns of the real list. */ className?: string; lines?: number; action?: boolean }) {
  return <Loading label={label} className={cn('grid gap-4', className)}>{times(count, (i) => <SkeletonCard key={i} {...card} />)}</Loading>
}

/** List rows: title, one line, and what sits beside them. */
export function SkeletonRows({ label, rows = 3, avatar, action, boxed = true }: { label: string; rows?: number; avatar?: boolean; action?: boolean; /** Off: lines between the rows only. */ boxed?: boolean }) {
  return (
    <Loading label={label} className={boxed ? 'grid gap-3' : 'divide-y divide-border border-y border-border'}>
      {times(rows, (i) => (
        <div key={i} className={cn('flex items-center gap-3', boxed ? 'rounded-lg border border-border p-3' : 'py-3')}>
          {avatar && <SkeletonAvatar />}
          <div className="min-w-0 flex-1"><Bar className="my-1 h-4 w-2/5" /><Bar className="my-1 h-3 w-3/5" /></div>
          {action && <SkeletonButton className="w-20" />}
        </div>
      ))}
    </Loading>
  )
}

/** The admin table itself, headings included, with shapes for values; stacked cards on phones, as `DataTable` does. */
export function SkeletonTable({ label, columns, rows = 5, thumb }: { label: string; columns: Column[]; rows?: number; /** Each row starts with a square picture. */ thumb?: boolean }) {
  return (
    <Loading label={label}>
      <DataTable caption="" columns={columns}>
        {times(rows, (row) => (
          <Row key={row}>
            {columns.map((column, i) => i === 0
              ? <RowHeader key={column.label}><div className="flex items-center gap-3">{thumb && <Bar className="size-20 shrink-0" />}<Bar className="my-1 h-4 w-36" /></div></RowHeader>
              : column.srOnly
                ? <ActionsCell key={column.label}><SkeletonButton className="h-11 w-24 md:h-9" /></ActionsCell>
                : <Cell key={column.label} label={column.label} align={column.align}><Bar className={cn('my-1 h-3', column.align === 'right' ? 'w-10 md:ml-auto' : 'w-20')} /></Cell>)}
          </Row>
        ))}
      </DataTable>
    </Loading>
  )
}

/** Number cards; `className` is the grid of the real ones. */
export function SkeletonStats({ count = 4, className = 'grid grid-cols-2 gap-3 lg:grid-cols-4' }: { count?: number; className?: string }) {
  return (
    <div className={className}>
      {times(count, (i) => (
        <div key={i} className="rounded-md border border-border p-4">
          <Bar className="my-1 h-3 w-3/5" /><Bar className="mt-2 mb-1 h-6 w-16" /><Bar className="mt-2 mb-1 h-3 w-4/5" />
        </div>
      ))}
    </div>
  )
}

/** The dashboard's numbers: cards, then the two daily charts. */
export function SkeletonDashboard({ label }: { label: string }) {
  return (
    <Loading label={label}>
      <SkeletonStats count={3} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {times(2, (i) => (
          <div key={i} className="rounded-md border border-border p-4">
            <Bar className="my-1 h-3 w-2/5" /><SkeletonText lines={2} className="mt-1" />
            <Bar className="mt-9 h-24 w-full" />
            <div className="mt-2 flex justify-between"><Bar className="my-0.5 h-2.5 w-10" /><Bar className="my-0.5 h-2.5 w-10" /></div>
          </div>
        ))}
      </div>
    </Loading>
  )
}

/** A bordered panel of a section: a heading line, then rows of text. */
export function SkeletonPanel({ label, lines = 4 }: { label: string; lines?: number }) {
  return (
    <Loading label={label} className="rounded-xl border border-border p-4 sm:p-6">
      <Bar className="h-7 w-2/5" />
      <SkeletonText lines={lines} className="mt-4 gap-2" />
    </Loading>
  )
}

/** Labels, fields and the button of a form. */
export function SkeletonForm({ label, fields = 3 }: { label: string; fields?: number }) {
  return (
    <Loading label={label} className="grid gap-5">
      {times(fields, (i) => <div key={i} className="grid gap-1.5"><Bar className="my-1 h-3 w-32" /><Bar className="h-11 w-full rounded-md" /></div>)}
      <SkeletonButton className="w-36" />
    </Loading>
  )
}

/** One work of the feed, as `FeedCard` draws it. */
export function SkeletonWork() {
  return (
    <div>
      <SkeletonImage />
      <div className="mt-2 flex items-center gap-2"><SkeletonAvatar className="size-6" /><Bar className="h-4 w-1/2" /></div>
    </div>
  )
}

/** Same columns as the Home Work grid (`WorkGrid`). */
export function SkeletonPortfolio({ label = 'Loading work…', count = 10 }: { label?: string; count?: number }) {
  return (
    <Loading label={label} className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {times(count, (i) => <SkeletonWork key={i} />)}
    </Loading>
  )
}

/** Photos of one supplier, in the columns of the real list. */
export function SkeletonPhotos({ label, count = 6, className = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4' }: { label: string; count?: number; className?: string }) {
  return <Loading label={label} className={className}>{times(count, (i) => <SkeletonImage key={i} />)}</Loading>
}

/** Topic and category tiles: a picture over a name. */
export function SkeletonTiles({ label, className }: { label: string; className: string }) {
  return (
    <Loading label={label} className={className}>
      {times(8, (i) => <div key={i} className="overflow-hidden rounded-lg border-2 border-border"><Bar className="h-28 rounded-none" /><div className="flex h-14 items-center px-4"><Bar className="h-5 w-2/5" /></div></div>)}
    </Loading>
  )
}

/** Same grid as the Promo Studio template and design cards. */
export function SkeletonDesigns({ label }: { label: string }) {
  return (
    <Loading label={label} className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 md:grid-cols-3 2xl:grid-cols-4">
      {times(6, (i) => <div key={i}><SkeletonImage className="aspect-square rounded-lg" /><Bar className="mt-2 h-5 w-2/3" /><Bar className="mt-2 h-4 w-1/2" /></div>)}
    </Loading>
  )
}

/** Same grid as `SupplierResults`' cards. */
export function SkeletonSuppliers({ label = 'Loading suppliers…', count = 6 }: { label?: string; count?: number }) {
  return (
    <Loading label={label} className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {times(count, (i) => (
        <div key={i} className="flex flex-col items-center rounded-xl border border-border p-1.5 pb-6">
          <Bar className="h-24 w-full rounded-lg" />
          <SkeletonAvatar className="-mt-10 size-20 ring-4 ring-white" />
          <Bar className="mt-4 h-5 w-1/2" />
          <Bar className="mt-2 h-4 w-1/3" />
          <Bar className="mt-3 h-8 w-2/5 rounded-md" />
          <SkeletonButton className="mt-6 w-[calc(100%-1.5rem)]" />
        </div>
      ))}
    </Loading>
  )
}

/** The services and packages page: two sections of rows with their buttons. */
export function SkeletonService({ label }: { label: string }) {
  return (
    <Loading label={label}>
      <Bar className="h-8 w-64 max-w-full" />
      <SkeletonText className="mt-1 max-w-md" />
      <div className="mt-6 grid gap-6">
        {times(2, (section) => (
          <div key={section} className="rounded-lg border border-border p-5 sm:p-6">
            <Bar className="my-1 h-5 w-28" />
            <div className="mt-6 flex items-center justify-between"><Bar className="h-3 w-20" /><SkeletonButton /></div>
            <div className="mt-4 divide-y divide-border">
              {times(2, (row) => (
                <div key={row} className="flex flex-col gap-3 py-4 sm:flex-row sm:justify-between">
                  <div className="min-w-0 flex-1"><Bar className="my-1 h-4 w-2/5" /><Bar className="mt-2 mb-1 h-3 w-3/5" /></div>
                  <div className="flex gap-2"><SkeletonButton className="h-10 w-16" /><SkeletonButton className="h-10" /></div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Loading>
  )
}

/** Banner, avatar, name lines and content, as `ProfileLayout` draws them; `compact` is its low header on the owner's tabs. */
export function SkeletonProfile({ label = 'Loading supplier profile…', compact = false }: { label?: string; compact?: boolean }) {
  return (
    <Loading label={label}>
      <Bar className={cn('rounded-none', compact ? 'hidden h-28 lg:block' : 'h-32 sm:h-[310px]')} />
      <div className={cn('mx-auto grid w-full max-w-[1600px] px-4 pb-16 sm:px-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12 lg:px-8', compact ? 'gap-2' : 'gap-5')}>
        <div className={compact ? 'mt-3 flex items-center gap-3 lg:-mt-16 lg:block' : '-mt-12 sm:-mt-16'}>
          <SkeletonAvatar className={compact ? 'lg:size-32 lg:border-4 lg:border-white' : 'size-24 border-4 border-white sm:size-32'} />
          <Bar className={compact ? 'h-5 w-40 lg:mt-4 lg:h-8 lg:w-3/4' : 'mt-4 h-8 w-3/4'} />
          <div className={cn(compact && 'hidden lg:block')}>
            <SkeletonText className="mt-2 w-1/2" />
            <SkeletonText lines={4} className="mt-5 gap-3" />
            <SkeletonButton className="mt-6 w-full" />
          </div>
        </div>
        <div className="min-w-0 lg:pt-8">
          <div className="flex h-11 items-center gap-6 overflow-hidden border-b border-border">{times(compact ? 6 : 3, (i) => <Bar key={i} className="h-4 w-16 shrink-0" />)}</div>
          {compact
            ? <div className="pt-6"><Bar className="h-8 w-48" /><SkeletonText lines={3} className="mt-4 gap-2" /></div>
            : <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{times(3, (i) => <SkeletonImage key={i} />)}</div>}
        </div>
      </div>
    </Loading>
  )
}

/** A row of thumbnails, for More Like This in the dark photo viewer. */
export function SkeletonThumbs() {
  return (
    <Loading label="Loading similar work…" className="flex gap-3 [--skeleton-shine:rgb(255_255_255/0.1)] [--skeleton:rgb(255_255_255/0.14)]">
      {times(3, (i) => <Bar key={i} className="h-24 w-32 sm:h-28 sm:w-36" />)}
    </Loading>
  )
}

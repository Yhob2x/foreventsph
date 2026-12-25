import type { ReactNode } from 'react'
import type { Part } from '@/components/planner/plan-text'
import { cn } from '@/lib/utils'

/** How much is done, as a ring. The number stands in it or beside it in words. */
export function Ring({ percent, className, children }: { percent: number; className?: string; children?: ReactNode }) {
  return (
    <span aria-hidden="true" className={cn('relative inline-flex shrink-0 items-center justify-center', className)}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
        <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" className="stroke-muted" />
        {percent > 0 && <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" pathLength="100" strokeDasharray={`${percent} 100`} className="stroke-brand transition-[stroke-dasharray] duration-200 motion-reduce:transition-none" />}
      </svg>
      <span className="relative font-semibold tabular-nums">{children}</span>
    </span>
  )
}

/** Parts of one whole as a single bar. The legend writes every value out, so the bar itself is only a picture. */
export function PartsBar({ parts, legend = true, className }: { parts: Part[]; legend?: boolean; className?: string }) {
  return (
    <div className={className}>
      <div aria-hidden="true" className="flex h-4 gap-0.5 overflow-hidden rounded-full bg-muted">
        {parts.filter((part) => part.value > 0).map((part) => <span key={part.label} title={`${part.label}: ${part.text}`} className={cn('min-w-1.5 basis-0 transition-[flex-grow] duration-200 motion-reduce:transition-none', part.color)} style={{ flexGrow: part.value }} />)}
      </div>
      {legend && (
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {parts.map((part) => (
            <div key={part.label} className="flex items-center gap-2">
              <span aria-hidden="true" className={cn('size-3 shrink-0 rounded-full border border-foreground/15', part.color)} />
              <dt className="text-muted-foreground">{part.label}</dt><dd className="font-semibold tabular-nums">{part.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

/** Moments in order on one line, each with its time or date above it. */
export function Rail({ rows }: { rows: { key: string | number; when: string; title: string; note?: string }[] }) {
  return (
    <ol>
      {rows.map(({ key, when, title, note }) => (
        <li key={key} className="relative grid grid-cols-[0.75rem_minmax(0,1fr)] gap-x-4 pb-4 before:absolute before:top-4 before:-bottom-1 before:left-1.5 before:w-px before:bg-border last:pb-0 last:before:hidden">
          <span aria-hidden="true" className="relative mt-1 size-3 rounded-full border-2 border-brand bg-background" />
          <div className="min-w-0"><p className="text-sm text-muted-foreground tabular-nums">{when}{note && <span className="pl-3">{note}</span>}</p><p className="font-medium break-words">{title}</p></div>
        </li>
      ))}
    </ol>
  )
}

/** First letters of a person or family. The name stands beside it. */
export function Initials({ name, className }: { name: string; className?: string }) {
  const words = name.trim().split(/\s+/)
  const letters = [words[0], ...words.slice(1).slice(-1)].map((word) => word.charAt(0).toUpperCase()).join('')
  return <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-sm font-semibold text-brand-strong', className)}>{letters}</span>
}

/** A square with an icon in front of a row or heading. */
export const IconTile = ({ className, children }: { className?: string; children: ReactNode }) => <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-strong [&_svg]:size-5', className)}>{children}</span>

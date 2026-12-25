import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Props = { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }

/** Frame of every admin page: one h1, a short intro, the page's main action, then the content. */
export function AdminPage({ title, intro, actions, children }: Props) {
  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
          {intro && <p className="mt-1 max-w-prose text-sm text-pretty text-muted-foreground">{intro}</p>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  )
}

/** Row of filters above a list: full width on phones, side by side from `sm`. Give `grid-cols-2` for many short ones. */
export function FilterBar({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('grid gap-4 sm:flex sm:flex-wrap sm:items-end', className)}>{children}</div>
}

/** Visible label above a filter control. */
export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm sm:w-52">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  )
}

import type { ReactNode } from 'react'
import type { PlanChange } from '@/components/planner/use-plan-change'
import type { Plan } from '@/lib/event-plans'

/** `canEdit` only hides controls; the server checks every change. */
export type PlanTabProps = { plan: Plan; canEdit: boolean; change: PlanChange; contactConsent?: string | null }

export function TabHeader({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 max-w-prose">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        {text && <p className="mt-1 text-sm text-muted-foreground">{text}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="mt-6 rounded-lg bg-muted p-8 text-center">{children}</div>
}

/** How much is done, as a bar and in words. */
export function Progress({ done, total, percent }: Plan['progress']) {
  return (
    <div>
      <p className="text-sm"><span className="font-semibold tabular-nums">{percent}%</span> <span className="text-muted-foreground">{done} of {total} {total === 1 ? 'task' : 'tasks'} done</span></p>
      <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${percent}%` }} /></div>
    </div>
  )
}

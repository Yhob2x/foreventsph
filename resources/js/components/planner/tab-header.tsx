import type { DafynIcon } from 'dafyn'
import type { ReactNode } from 'react'
import type { PlanChange } from '@/components/planner/use-plan-change'
import { Ring } from '@/components/planner/visuals'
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

export function Empty({ icon: Icon, children }: { icon?: DafynIcon; children: ReactNode }) {
  return <div className="mt-6 rounded-lg bg-muted p-8 text-center">{Icon && <Icon aria-hidden="true" className="mx-auto mb-3 size-10 text-muted-foreground" />}{children}</div>
}

/** How much is done, as a ring and in words. */
export function Progress({ done, total, percent }: Plan['progress']) {
  return (
    <div className="flex items-center gap-4">
      <Ring percent={percent} className="size-20 text-lg">{percent}%</Ring>
      <p className="text-sm"><span className="block text-lg font-semibold tabular-nums"><span className="sr-only">{percent}%, </span>{done} of {total}</span> <span className="text-muted-foreground">{total === 1 ? 'task' : 'tasks'} done</span></p>
    </div>
  )
}

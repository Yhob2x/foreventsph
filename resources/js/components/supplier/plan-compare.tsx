import { CheckIcon, MinusIcon } from 'dafyn'
import { useId, type ComponentProps } from 'react'
import { PLAN_GROUPS, planRows, planRowText, type PlanOffer, type PlanRow } from '@/lib/supplier/billing'
import { cn } from '@/lib/utils'

// Looks only, like the cards on the Plan page. A plan with another code gets the plain look.
const BADGE: Record<string, string> = { pro: 'border-primary text-brand-strong' }

/** The supplier's own plan, next to the business name. Never on public pages: it could read as a quality rating (BR-235). */
export function PlanBadge({ plan }: { plan: { code: string; name: string } }) {
  return <p className={cn('w-fit shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold lg:mt-2', BADGE[plan.code] ?? 'border-border')}>{plan.name} plan</p>
}

function Mark({ included }: { included: boolean }) {
  const Icon = included ? CheckIcon : MinusIcon
  return <Icon aria-hidden="true" className={cn('size-4 shrink-0', !included && 'opacity-60')} />
}

/** Included and not included rows of one plan. */
export function PlanRowList({ rows, className, ...props }: { rows: PlanRow[] } & ComponentProps<'ul'>) {
  return (
    <ul className={cn('grid content-start gap-x-6 gap-y-1.5 text-sm', className)} {...props}>
      {rows.map((row) => (
        <li key={row.label} className="flex items-start gap-2">
          <span className="mt-0.5"><Mark included={row.value !== false} /></span>
          <span>{row.value === false && <span className="sr-only">Not included: </span>}<span>{planRowText(row)}</span></span>
        </li>
      ))}
    </ul>
  )
}

/** The rows of one plan under what they are good for. */
export function PlanGroups({ rows, className }: { rows: PlanRow[]; className?: string }) {
  const id = useId()
  return (
    <div className={cn('grid gap-4', className)}>
      {groupsOf(rows).map((group) => (
        <div key={group}>
          <p id={`${id}-${group}`} className="mb-1.5 text-sm font-semibold">{PLAN_GROUPS[group]}</p>
          <PlanRowList rows={rows.filter((row) => row.group === group)} aria-labelledby={`${id}-${group}`} />
        </div>
      ))}
    </div>
  )
}

const groupsOf = (rows: PlanRow[]) => (Object.keys(PLAN_GROUPS) as PlanRow['group'][]).filter((group) => rows.some((row) => row.group === group))

/** Every plan side by side; the supplier's own column is marked in words and color. */
export function PlanTable({ plans, className }: { plans: PlanOffer[]; className?: string }) {
  const columns = plans.map((plan) => ({ plan, rows: planRows(plan.limits) }))
  // A plan without a value for a limit has no row for it, so take the labels of every plan.
  const all = columns.flatMap(({ rows }) => rows)
  const labelsOf = (group: PlanRow['group']) => [...new Set(all.filter((row) => row.group === group).map((row) => row.label))]
  const mine = (plan: PlanOffer) => plan.is_current && 'bg-brand-subtle'
  return (
    <table className={cn('w-full text-sm tabular-nums', className)}>
      <caption className="mb-2 text-left text-base font-medium">Compare plans</caption>
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className="py-3 pr-3 text-left font-medium">Feature</th>
          {columns.map(({ plan }) => (
            <th key={plan.code} scope="col" className={cn('px-3 py-3 text-center align-top font-semibold', mine(plan))}>
              {plan.name}{plan.is_current && <>{' '}<span className="block text-xs font-medium text-brand-strong">Your plan</span></>}
            </th>
          ))}
        </tr>
      </thead>
      {groupsOf(all).map((group) => (
      <tbody key={group} className="divide-y divide-border border-b border-border">
        <tr>
          <th scope="rowgroup" className="pt-5 pb-2 text-left font-semibold">{PLAN_GROUPS[group]}</th>
          {columns.map(({ plan }) => <td key={plan.code} className={cn(mine(plan))} />)}
        </tr>
        {labelsOf(group).map((label) => (
          <tr key={label}>
            <th scope="row" className="py-3 pr-3 text-left font-normal">{label}</th>
            {columns.map(({ plan, rows }) => {
              const value = rows.find((row) => row.label === label)?.value
              return (
                <td key={plan.code} className={cn('px-3 py-3 text-center', mine(plan))}>
                  {typeof value === 'boolean'
                    ? <span className="inline-flex"><Mark included={value} /><span className="sr-only">{value ? 'Included' : 'Not included'}</span></span>
                    : value ?? 'Not set'}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
      ))}
    </table>
  )
}

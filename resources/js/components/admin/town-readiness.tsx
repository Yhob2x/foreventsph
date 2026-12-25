import { CheckIcon, CloseIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { percent } from '@/lib/admin/format'
import type { TownReadiness } from '@/lib/taxonomy/api'
import { cn } from '@/lib/utils'

const number = (value: number) => value.toLocaleString('en-PH')
const monthName = (month: string) => new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01T00:00:00`))

function Check({ met, children }: { met: boolean; children: ReactNode }) {
  const Icon = met ? CheckIcon : CloseIcon
  return (
    <li className="flex gap-3 text-sm">
      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', met ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground')}><Icon aria-hidden="true" className="size-4" /></span>
      <span className="min-w-0 pt-0.5"><span className="sr-only">{met ? 'Reached: ' : 'Not reached: '}</span>{children}</span>
    </li>
  )
}

/** The figures behind opening another town (WP-5.5, MASTER_BLUEPRINT §20.4), and closed towns people look for. */
export function TownReadinessPanel({ data }: { data: TownReadiness }) {
  const { gate, demand } = data
  return (
    <section aria-labelledby="readiness" className="grid gap-6 rounded-xl border border-border p-5 lg:grid-cols-[3fr_2fr] lg:gap-10">
      <div>
        <h2 id="readiness" className="text-lg font-semibold text-balance">{gate.met ? 'The figures for another town are reached' : 'Not ready for another town yet'}</h2>
        <ul className="mt-4 grid gap-3">
          <Check met={gate.businesses.met}>{number(gate.businesses.value)} of {gate.businesses.needed} public businesses serve Kabankalan today</Check>
          <Check met={gate.services.met}>{number(gate.services.value)} of {gate.services.needed} services have a business there</Check>
          {gate.months.map((month) => (
            <Check key={month.month} met={month.met}>
              {monthName(month.month)}: {number(month.inquiries)} of {gate.inquiries_needed} inquiries, {month.response_rate === null ? 'too few to measure answers' : `${percent(month.response_rate)} answered`} ({percent(gate.response_rate_needed)} needed)
            </Check>
          ))}
        </ul>
        <p className="mt-4 max-w-prose text-sm text-pretty text-muted-foreground">Costs and your time to review new suppliers are not measured here. Business counts of earlier months are not recorded.</p>
      </div>
      <div>
        <h3 className="font-semibold">Closed towns people search for</h3>
        {demand.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nobody typed the name of a closed town in the last 90 days.</p> : (
          <ol className="mt-3 grid gap-2 text-sm">
            {demand.slice(0, 5).map((town) => <li key={town.slug} className="flex justify-between gap-4"><span>{town.name}</span><span className="tabular-nums text-muted-foreground">{number(town.searches)} {town.searches === 1 ? 'search' : 'searches'}</span></li>)}
          </ol>
        )}
      </div>
    </section>
  )
}

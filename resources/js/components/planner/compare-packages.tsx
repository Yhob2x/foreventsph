import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon } from 'dafyn'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { fieldClass } from '@/components/planner/event-form'
import { MessageButton } from '@/components/planner/suppliers-tab'
import { SkeletonRows } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import type { Plan, PlanBudgetItem } from '@/lib/event-plans'
import { guestRange } from '@/lib/format/count'
import { packagePrice, peso } from '@/lib/format/price'
import { fullPackagesKey, fullPackageUrl, listFullPackages, type FullPackage } from '@/lib/public/full-packages'

const centavos = (amount: string | null | undefined) => Math.round(Number(amount ?? 0) * 100)
const money = (amount: number) => peso(amount / 100)
/** The best number there is for a line: the real cost, then a quote, then the plan. */
const costOf = (item: PlanBudgetItem) => item.actual_amount ?? item.quoted_amount ?? item.planned_amount

/** Tries a package against the plan's own costs. Nothing here is saved or sent. */
function Trial({ plan, item }: { plan: Plan; item: FullPackage }) {
  // Lines the package does not cover are paid on top of it.
  const [extra, setExtra] = useState<string[]>([])
  const lines = plan.budget.items
  const own = lines.reduce((sum, line) => sum + centavos(costOf(line)), 0)
  const onTop = lines.filter((line) => extra.includes(line.id)).reduce((sum, line) => sum + centavos(costOf(line)), 0)
  // A price per person counts for all guests; one per hour or in the organizer's own words gives no total.
  const times = !item.price_basis || item.price_basis === 'per event' ? 1 : item.price_basis === 'per head' ? plan.guest_count : null
  const hasPrice = item.price_type !== 'on_request' && item.price_from !== null
  const priced = hasPrice && !!times
  const cost = centavos(item.price_from) * (times ?? 0)
  const total = cost + onTop
  const from = priced && item.price_type !== 'fixed' ? 'From ' : ''
  const difference = total - own
  const missing = lines.filter((line) => !costOf(line)).length

  return (
    <>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="compare-own" className="rounded-lg border border-border p-4 sm:p-5">
          <h4 id="compare-own" className="font-semibold">Your own plan</h4>
          <p className="text-2xl font-semibold tabular-nums">{own > 0 ? money(own) : 'No amounts yet'}</p>
          <p className="mt-1 text-sm text-muted-foreground">Tick what the package covers. What you leave out, you still pay yourself.</p>
          {lines.length === 0 ? <p className="mt-4 text-sm">Add budget items first, then compare.</p> : (
            <ul className="mt-3 divide-y divide-border">
              {lines.map((line) => (
                <li key={line.id}>
                  <label className="flex min-h-11 items-center gap-3 py-1.5 text-sm">
                    <input type="checkbox" checked={!extra.includes(line.id)} onChange={(event) => setExtra(event.target.checked ? extra.filter((id) => id !== line.id) : [...extra, line.id])} className="size-5 shrink-0 accent-primary" />
                    <span className="min-w-0 flex-1 break-words">{line.name}</span>
                    <span className="shrink-0 tabular-nums">{peso(costOf(line)) ?? <span className="text-muted-foreground">No amount</span>}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="compare-package" className="rounded-lg border border-brand/40 bg-brand-subtle/40 p-4 sm:p-5">
          <h4 id="compare-package" className="font-semibold break-words">{item.name}</h4>
          <p className="text-2xl font-semibold tabular-nums">{packagePrice(item)}</p>
          <p className="mt-1 text-sm text-muted-foreground">By {item.supplier.name}{guestRange(item.min_guests, item.max_guests) && `. ${guestRange(item.min_guests, item.max_guests)}`}</p>
          {item.inclusions.length > 0
            ? <ul className="mt-3 grid gap-1.5 text-sm">{item.inclusions.map((text, i) => <li key={i} className="flex gap-2"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" /><span className="min-w-0 break-words">{text}</span></li>)}</ul>
            : <p className="mt-3 text-sm">The organizer did not list what is included. Ask before you compare.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="outline" className="h-11 px-4"><Link href={fullPackageUrl(item)}>See photos and suppliers</Link></Button>
            <MessageButton key={item.id} plan={plan} supplier={item.supplier} interest={`package:${item.name}`} />
          </div>
        </section>
      </div>
      <div role="status" className="mt-5 rounded-lg bg-muted p-4 sm:p-5">
        {hasPrice && !priced ? <p>This price is {item.price_basis}, so {item.price_basis === 'per head' ? 'add the number of guests to your plan' : 'ask the organizer for a total'} to compare.</p> : !priced ? <p>This organizer gives a price on request, so ask them first to compare the totals.</p> : own === 0 ? <p>Write down amounts in your budget to compare the totals.</p> : <>
          <p className="text-lg font-semibold">{difference === 0 ? 'Both cost the same' : `The package is ${money(Math.abs(difference))} ${difference < 0 ? 'less' : 'more'} than your own plan`}</p>
          <p className="mt-1 text-sm">{onTop > 0
            ? `${from}${money(cost)} for the package and ${money(onTop)} you pay yourself is ${money(total)}. Your own plan is ${money(own)}.`
            : `${from}${money(total)} for the package. Your own plan is ${money(own)}.`}</p>
          {from && <p className="mt-1 text-sm text-muted-foreground">This uses the organizer’s lowest price. Yours can be higher.</p>}
          {missing > 0 && <p className="mt-1 text-sm text-muted-foreground">{missing} of your budget items {missing === 1 ? 'has' : 'have'} no amount yet, so your own plan can cost more.</p>}
        </>}
      </div>
    </>
  )
}

/** "Compare with full packages" (WP-8.2): the plan next to what organizers offer for the same event. */
export function ComparePackages({ plan }: { plan: Plan }) {
  const [everywhere, setEverywhere] = useState(false)
  const [picked, setPicked] = useState('')
  const filters = everywhere
    ? { event_type: plan.event_type.slug }
    : { event_type: plan.event_type.slug, location: plan.location?.slug, guests: plan.guest_count ? String(plan.guest_count) : undefined }
  const query = useQuery({ queryKey: fullPackagesKey(filters), queryFn: () => listFullPackages(filters) })
  const items = query.data?.data ?? []
  const item = items.find((one) => one.id === picked) ?? items[0]

  return (
    <section aria-labelledby="compare-heading" className="mt-6 rounded-lg border border-border p-4 sm:p-6">
      <h3 id="compare-heading" className="text-lg font-semibold">Compare with full packages</h3>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">See what it costs when one organizer runs the whole event. Try as much as you like: nothing here changes your plan, and organizers do not see it.</p>
      {query.isError ? <div className="mt-4"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>
        : !query.data ? <div className="mt-4"><SkeletonRows label="Loading packages…" rows={2} /></div>
          : !item ? (
            <div className="mt-4 rounded-lg bg-muted p-6 text-center text-sm">
              <p>{everywhere ? `No organizer offers a full ${plan.event_type.name.toLowerCase()} package yet.` : 'No full package fits your town and number of guests yet.'}</p>
              {!everywhere && (plan.location || plan.guest_count) && <Button type="button" variant="outline" className="mt-3 h-11 px-5" onClick={() => setEverywhere(true)}>Look at all of Negros, any size</Button>}
            </div>
          ) : <>
            <label className="mt-4 block max-w-xl text-sm font-medium">Package to compare
              <select value={item.id} onChange={(event) => setPicked(event.target.value)} className={fieldClass}>
                {items.map((one) => <option key={one.id} value={one.id}>{one.name} by {one.supplier.name}, {packagePrice(one)}</option>)}
              </select>
            </label>
            {(query.data.meta.last_page > 1) && <p className="mt-2 text-sm"><Link href={`/full-packages?event_type=${plan.event_type.slug}`} className="font-semibold text-brand-strong underline">See all {query.data.meta.total} packages</Link></p>}
            <Trial plan={plan} item={item} />
          </>}
    </section>
  )
}

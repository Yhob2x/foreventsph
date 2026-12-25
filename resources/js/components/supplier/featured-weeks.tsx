import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonCards } from '@/components/skeletons'
import { ConfirmButton } from '@/components/supplier/confirm-button'
import { PaymentFields } from '@/components/supplier/payment-fields'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { billingKey, manilaDate, pesoExact, withdrawPayment, type Billing, type CheckoutBody } from '@/lib/supplier/billing'
import {
  askWeekRefund, bookWeek, featuredWeeksKey, getFeaturedWeeks, getWeekChoices, moveWeek, type FeaturedWeek, type FeaturedWeeksOverview, type WeekChoice,
} from '@/lib/supplier/featured-weeks'

const DAY = 86_400_000
const monday = (date: string) => Date.parse(`${date}T00:00:00+08:00`)
const dates = (startsOn: string) => `${manilaDate(startsOn)} – ${manilaDate(new Date(monday(startsOn) + 6 * DAY).toISOString())}`
const REASON: Record<NonNullable<WeekChoice['reason']>, string> = { full: 'Full', yours: 'You already have a place', limit: 'At most 2 of your weeks in any 4' }
const STATE: Record<FeaturedWeek['state'], string> = {
  waiting: 'Waiting for our check', rebook: 'Needs another week', booked: 'Booked', running: 'Showing now', ended: 'Over', closed: 'Not booked',
}
const selectClass = 'h-11 w-full rounded-md border border-input bg-background px-3 text-base md:text-sm'

/** The next four weeks for a category and town. A week that cannot be chosen says why. */
function WeekChoices({ choices, value, onChange }: { choices: WeekChoice[]; value: string; onChange: (startsOn: string) => void }) {
  const name = useId()
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-sm font-medium">Week, Monday to Sunday</legend>
      {choices.map((week) => (
        <label key={week.starts_on} className="flex min-h-11 flex-wrap items-center gap-x-3 has-disabled:text-muted-foreground">
          <input type="radio" name={name} value={week.starts_on} disabled={week.reason !== null} checked={value === week.starts_on} onChange={() => onChange(week.starts_on)} className="size-5 accent-primary" />
          <span className="tabular-nums">{dates(week.starts_on)}</span>{' '}
          <span className="basis-full pl-8 text-sm text-muted-foreground sm:basis-auto sm:pl-0">{week.reason ? REASON[week.reason] : week.free === 1 ? '1 place free' : `${week.free} places free`}</span>
        </label>
      ))}
    </fieldset>
  )
}

const useChoices = (businessId: string, category: string, location: string) => useQuery({
  queryKey: [...featuredWeeksKey(businessId), category, location], queryFn: () => getWeekChoices(businessId, category, location), enabled: !!category && !!location,
})

function BuyWeek({ businessId, data, instructions, onSent }: { businessId: string; data: FeaturedWeeksOverview; instructions: string; onSent: () => void }) {
  const id = useId()
  const client = useQueryClient()
  const only = (items: { slug: string }[]) => (items.length === 1 ? items[0].slug : '')
  const [category, setCategory] = useState(() => only(data.categories))
  const [town, setTown] = useState(() => only(data.towns))
  const [startsOn, setStartsOn] = useState('')
  const [method, setMethod] = useState<CheckoutBody['method']>('gcash_manual')
  const [reference, setReference] = useState('')
  // One key per choice: a retry returns the same payment instead of a second one.
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [openedAt] = useState(() => Date.now())
  const choices = useChoices(businessId, category, town)
  const book = useMutation({
    mutationFn: () => bookWeek(businessId, { category, location: town, starts_on: startsOn, method, payer_reference: reference.trim(), idempotency_key: key }),
    onSuccess: onSent,
    // Show the weeks as they are now. Only a week that was taken is cleared; the reference always stays.
    onError: (error) => {
      if (toApiError(error).code === 'WEEK_TAKEN') setStartsOn('')
      void client.invalidateQueries({ queryKey: [...featuredWeeksKey(businessId), category, town] })
    },
  })
  const choose = (change: () => void) => { book.reset(); setKey(crypto.randomUUID()); change() }
  const enough = !!choices.data && choices.data.listed >= data.min_businesses
  const submit = (event: FormEvent) => { event.preventDefault(); if (!book.isPending) book.mutate() }

  return (
    <form onSubmit={submit} aria-label="Buy a featured week" className="mt-4 grid gap-5 rounded-lg border border-border p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-category`}>Category</Label>
          <select id={`${id}-category`} required value={category} onChange={(event) => choose(() => { setCategory(event.target.value); setStartsOn('') })} className={selectClass}>
            <option value="" disabled>Choose a category</option>
            {data.categories.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-town`}>Town</Label>
          <select id={`${id}-town`} required value={town} onChange={(event) => choose(() => { setTown(event.target.value); setStartsOn('') })} className={selectClass}>
            <option value="" disabled>Choose a town</option>
            {data.towns.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </div>
      </div>
      <div aria-live="polite" className="text-sm empty:hidden">
        {choices.isLoading ? 'Loading the weeks…'
          : choices.data && (enough ? `${choices.data.listed === 1 ? '1 business is' : `${choices.data.listed} businesses are`} listed here.`
            : `Featured weeks open here when ${data.min_businesses} businesses are listed. Now there ${choices.data.listed === 1 ? 'is 1' : `are ${choices.data.listed}`}.`)}
      </div>
      {choices.isError && <FormAlert error={withFieldMessage(choices.error)} onRetry={() => void choices.refetch()} />}
      {enough && <WeekChoices choices={choices.data!.weeks} value={startsOn} onChange={(value) => choose(() => setStartsOn(value))} />}
      {startsOn && (
        <>
          <p className="text-sm">Amount to pay: <span className="font-semibold tabular-nums">{pesoExact(data.price)}</span></p>
          {monday(startsOn) - openedAt < 2 * DAY && <p className="text-sm">This week starts soon. We check payments within one working day. If we are late, you choose another week or get a refund.</p>}
          <PaymentFields instructions={instructions} method={method} onMethod={setMethod} reference={reference} onReference={setReference} />
        </>
      )}
      <FormAlert error={book.isError ? withFieldMessage(book.error) : null} />
      {startsOn && <Button type="submit" size="lg" className="justify-self-start" disabled={book.isPending}>{book.isPending ? 'Sending…' : 'Send payment details'}</Button>}
    </form>
  )
}

function WeekRow({ businessId, week, owner, suspended, onDone }: { businessId: string; week: FeaturedWeek; owner: boolean; suspended: boolean; onDone: (message: string) => void }) {
  const [moving, setMoving] = useState(false)
  const [startsOn, setStartsOn] = useState('')
  const choices = useChoices(businessId, moving ? week.category.slug : '', week.location.slug)
  const withdraw = useMutation({ mutationFn: () => withdrawPayment(businessId, week.payment_id), onSuccess: () => onDone('Payment withdrawn. The place is free again.') })
  const refund = useMutation({ mutationFn: () => askWeekRefund(businessId, week.id), onSuccess: () => onDone('Refund asked. We tell you when it is recorded.') })
  const move = useMutation({
    mutationFn: () => moveWeek(businessId, week.id, startsOn),
    onSuccess: () => { setMoving(false); onDone('Your week is moved.') },
    onError: () => { setStartsOn(''); void choices.refetch() },
  })
  const error = [withdraw, refund, move].find((action) => action.isError)?.error
  const views = week.profile_views === 1 ? '1 profile view came from it' : `${week.profile_views} profile views came from it`

  return (
    <li className="grid gap-2 py-4 text-sm">
      <p className="flex flex-wrap justify-between gap-2">
        <span className="font-medium">{week.category.name}, {week.location.name}</span>
        <span>{STATE[week.state]}</span>
      </p>
      <p className="text-muted-foreground">{manilaDate(week.starts_on)} – {manilaDate(week.ends_on)}{(week.state === 'running' || week.state === 'ended') && ` · ${views}`}</p>
      {week.state === 'rebook' && <p>You can choose another week at no extra cost, or ask for a refund.</p>}
      {week.refund_requested && <p className="font-medium">Refund asked. We tell you when it is recorded.</p>}
      <FormAlert error={error ? withFieldMessage(error) : null} />
      {owner && moving && (
        <form aria-label="Choose another week" onSubmit={(event) => { event.preventDefault(); if (startsOn && !move.isPending) move.mutate() }} className="grid gap-3 rounded-md border border-border p-4">
          {choices.isPending && <p role="status">Loading the weeks…</p>}
          {choices.isError && <FormAlert error={withFieldMessage(choices.error)} onRetry={() => void choices.refetch()} />}
          {choices.data && <WeekChoices choices={choices.data.weeks} value={startsOn} onChange={setStartsOn} />}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" size="lg" disabled={!startsOn || move.isPending}>{move.isPending ? 'Saving…' : 'Use this week'}</Button>
            <Button type="button" variant="outline" size="lg" onClick={() => setMoving(false)}>Not now</Button>
          </div>
        </form>
      )}
      {owner && !moving && (
        <div className="flex flex-wrap items-start gap-3 empty:hidden">
          {(week.state === 'waiting' || week.payment_pending) && <ConfirmButton label="Withdraw" question="Withdraw this payment? foreventsPh will not check it, and the place is free for others. If you already sent the money, keep it." confirmLabel="Yes, withdraw it" pending={withdraw.isPending} onConfirm={() => withdraw.mutate()} />}
          {week.state === 'rebook' && !suspended && <Button type="button" size="lg" onClick={() => { move.reset(); setMoving(true) }}>Choose another week</Button>}
          {(week.state === 'rebook' || week.state === 'booked') && !week.refund_requested && (
            <ConfirmButton label="Ask for a refund" question={week.state === 'booked' ? 'Ask for a refund? Your place is cancelled when foreventsPh records the refund. If the week starts before that, it runs.' : 'Ask for a refund for this week?'} confirmLabel="Yes, ask for a refund" pending={refund.isPending} onConfirm={() => refund.mutate()} />
          )}
        </div>
      )}
    </li>
  )
}

/** Featured weeks on the Plan page (WP-4.9): what they are, buying one, and the weeks bought before. */
export function FeaturedWeeks({ businessId, billing, suspended }: { businessId: string; billing: Billing; suspended: boolean }) {
  const client = useQueryClient()
  const heading = useRef<HTMLHeadingElement>(null)
  const [note, setNote] = useState('')
  const query = useQuery({ queryKey: featuredWeeksKey(businessId), queryFn: () => getFeaturedWeeks(businessId) })
  const data = query.data
  const done = (message: string) => {
    setNote(message)
    heading.current?.focus()
    void client.invalidateQueries({ queryKey: billingKey(businessId) }) // also the weeks, which are under it
  }
  // Nothing to sell and nothing bought: the page already says that payments are not open.
  if (data && !data.open && data.weeks.length === 0) return null
  const waiting = data?.weeks.some((week) => week.state === 'waiting') || billing.payments.some((payment) => payment.week && payment.status === 'pending')
  // Why there is no form, in the order the supplier can do something about it.
  const closed = !data ? null : suspended ? 'You cannot buy a week while your business is suspended. Do not send money now.'
    : !data.open ? 'Featured weeks are not open for payment right now.'
      : !data.on_plan ? `Comes with ${billing.plans.filter((plan) => plan.limits.featured_eligible).map((plan) => plan.name).join(' or ') || 'a paid plan'}. You pay for each week apart.`
        : !data.public ? 'Publish your business first. Only a public business can be featured.'
          : !billing.can_manage ? 'Only the owner can buy a week.'
            : waiting ? 'You can buy another week after we have checked the payment that is waiting.' : null

  return (
    <section aria-labelledby="featured-weeks-heading">
      <h3 ref={heading} tabIndex={-1} id="featured-weeks-heading" className="scroll-mt-24 text-lg font-medium outline-none">Featured week{data && `, ${pesoExact(data.price)}`}</h3>
      <p className="mt-1 text-sm text-muted-foreground">Your business above the results for one category in one town, from Monday to Sunday, labeled “Featured”. Your place in the normal results does not change.</p>
      <p role="status" className="mt-2 text-sm font-medium empty:mt-0">{note}</p>
      {query.isPending ? <SkeletonCards label="Loading featured weeks…" count={1} lines={3} />
        : !data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
          : (
            <>
              {closed ? <p className="mt-2 text-sm font-medium">{closed}</p>
                : billing.payment_instructions && <BuyWeek businessId={businessId} data={data} instructions={billing.payment_instructions} onSent={() => done('Payment details sent. The place is held while we check them.')} />}
              {data.weeks.length > 0 && (
                <>
                  <h4 className="mt-6 text-sm font-medium">Your weeks</h4>
                  <ul className="mt-2 divide-y divide-border border-y border-border">
                    {data.weeks.map((week) => <WeekRow key={week.id} businessId={businessId} week={week} owner={billing.can_manage} suspended={suspended} onDone={done} />)}
                  </ul>
                </>
              )}
            </>
          )}
    </section>
  )
}

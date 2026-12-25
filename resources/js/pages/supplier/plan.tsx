import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'dafyn'
import { useId, useRef, useState, type FormEvent, type Ref, type RefObject } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { PlanGroups, PlanRowList, PlanTable } from '@/components/supplier/plan-compare'
import { TrialButton } from '@/components/supplier/trial-button'
import { SkeletonCards } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useStartTrial } from '@/hooks/use-start-trial'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { cn } from '@/lib/utils'
import {
  billingKey, cancelPlan, checkout, fetchBilling, manilaDate, METHOD_LABEL, PAYMENT_STATUS_LABEL, pesoExact, planRows, resumePlan, withdrawPayment,
  type Billing, type CheckoutBody, type PlanOffer, type Subscription,
} from '@/lib/supplier/billing'

/** Looks only: prices, limits and features come from the server. A plan with another code gets the plain look. */
const CARD: Record<string, string> = { pro: 'border-primary' }

const NOT_OPEN = 'Paid plans are not open for payment yet.'

/** " — save ₱398" against 12 monthly payments, or nothing when a year costs no less. */
function annualSaving(plan: PlanOffer) {
  const saving = 12 * Number(plan.price_monthly) - Number(plan.price_annual)
  return plan.price_annual && saving > 0 ? ` — save ${pesoExact(saving)}` : ''
}

type Interval = CheckoutBody['billing_interval']

/** The interval the checkout starts at: the one already paid for, while the plan still offers it. */
const startInterval = (plan: PlanOffer, sub: Subscription | null): Interval => (sub?.billing_interval === 'annual' && plan.price_annual ? 'annual' : 'monthly')

/** Mirrors SubscriptionService::checkout: anything else starts a new plan, after the time left (BR-233). */
const isRenewal = (plan: PlanOffer, interval: Interval, sub: Subscription | null) =>
  !!sub && !sub.granted && sub.plan.code === plan.code && sub.billing_interval === interval

function CurrentPlan({ billing, headingRef }: { billing: Billing; headingRef: Ref<HTMLHeadingElement> }) {
  const sub = billing.current
  const plan = billing.plans.find((item) => item.is_current)
  const renewable = billing.payment_instructions && plan?.offered
  return (
    <section aria-labelledby="current-plan-heading">
      <h3 ref={headingRef} tabIndex={-1} id="current-plan-heading" className="scroll-mt-24 text-lg font-medium outline-none">Current plan: {billing.current_plan.name}</h3>
      {sub && (
        <ul className="mt-1 grid gap-1 text-sm text-muted-foreground">
          {sub.granted && !sub.trial && <li>Given by foreventsPh</li>}
          {billing.plan_held ? <li className="font-medium text-foreground">Your plan stays on while foreventsPh checks your payment.</li>
            : sub.status === 'past_due' && sub.grace_ends_at ? <li className="font-medium text-foreground">{renewable ? 'Renew by' : 'Ends on'} {manilaDate(sub.grace_ends_at)}</li>
            : sub.current_period_end && <li>{sub.trial ? 'Free trial until' : sub.cancel_at_period_end ? 'Ends on' : sub.granted ? 'Active until' : 'Paid until'} {manilaDate(sub.current_period_end)}</li>}
          {sub.trial && <li>It ends by itself and you pay nothing. Nothing is deleted. If you pay before that day, you keep the days you have left.</li>}
        </ul>
      )}
      {plan && (
        <>
          <h4 id="plan-includes" className="mt-4 text-sm font-medium">Your {plan.name} plan includes</h4>
          <PlanRowList rows={planRows(plan.limits).filter((row) => row.value !== false)} aria-labelledby="plan-includes" className="mt-2 sm:grid-cols-2" />
        </>
      )}
    </section>
  )
}

function CheckoutDialog({ businessId, plan, current, instructions, onClose, onSent, headingRef }: { businessId: string; plan: PlanOffer; current: Subscription | null; instructions: string; onClose: () => void; onSent: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  // One key per open dialog: a retry or double submit returns the same payment instead of a second one.
  const [key] = useState(() => crypto.randomUUID())
  const [interval, setBillingInterval] = useState(() => startInterval(plan, current))
  const [method, setMethod] = useState<CheckoutBody['method']>('gcash_manual')
  const [reference, setReference] = useState('')
  const sent = useRef(false)
  const submit = useMutation({
    mutationFn: () => checkout(businessId, { plan_code: plan.code, billing_interval: interval, method, payer_reference: reference.trim(), idempotency_key: key }),
    onSuccess: () => { sent.current = true; onSent() },
  })
  const renewal = isRenewal(plan, interval, current)
  // A renewal keeps the price the supplier subscribed at.
  const priceOf = (value: Interval) => (current && isRenewal(plan, value, current) ? current.price_amount
    : value === 'annual' && plan.price_annual ? plan.price_annual : plan.price_monthly)
  const periodEnd = current?.current_period_end ? manilaDate(current.current_period_end) : null
  const [openedAt] = useState(() => new Date())
  const timeLeft = !!current?.current_period_end && new Date(current.current_period_end) > openedAt
  const onSubmit = (event: FormEvent) => { event.preventDefault(); if (!submit.isPending) submit.mutate() }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Once sent, the focus and the page move to the message above the plans, not back to the button that opened this. */}
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={(event) => { if (sent.current) { event.preventDefault(); headingRef.current?.focus() } }}>
        <DialogHeader>
          <DialogTitle>{renewal ? 'Renew' : 'Pay for'} {plan.name}</DialogTitle>
          {/* Announced again when another period changes it. */}
          <DialogDescription aria-live="polite">
            {renewal
              ? `When foreventsPh confirms your payment, your plan is extended${periodEnd ? ` from ${periodEnd}` : ''}.`
              : timeLeft
                ? `You keep the time you have. The new ${interval === 'annual' ? '1 year' : '1 month'} is added after ${periodEnd}.`
                : 'Your plan starts when foreventsPh confirms your payment.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-5">
          {plan.price_annual && (
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-sm font-medium">Pay for</legend>
              {(['monthly', 'annual'] as const).map((value) => (
                <label key={value} className="flex min-h-11 items-center gap-3">
                  <input type="radio" name="interval" value={value} checked={interval === value} onChange={() => setBillingInterval(value)} className="size-5 accent-primary" />
                  {value === 'monthly' ? '1 month' : '1 year'}, {pesoExact(priceOf(value))}
                </label>
              ))}
            </fieldset>
          )}
          <p className="text-sm">Amount to pay: <span className="font-semibold tabular-nums">{pesoExact(priceOf(interval))}</span></p>
          <section aria-labelledby="instructions-heading">
            <h4 id="instructions-heading" className="text-sm font-medium">How to pay</h4>
            <p className="mt-1 rounded-md bg-muted px-4 py-3 text-sm whitespace-pre-wrap break-words">{instructions}</p>
          </section>
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-sm font-medium">You paid with</legend>
            {(['gcash_manual', 'bank_transfer_manual'] as const).map((value) => (
              <label key={value} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} className="size-5 accent-primary" />
                {METHOD_LABEL[value]}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-2">
            <Label htmlFor="payer-reference">Reference number</Label>
            <Input id="payer-reference" required minLength={4} maxLength={100} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
            <p className="text-sm text-muted-foreground">From your GCash or bank receipt. Send the money first, then fill this in.</p>
          </div>
          <FormAlert error={submit.isError ? withFieldMessage(submit.error) : null} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" size="lg" onClick={onClose}>Close</Button>
            <Button type="submit" size="lg" disabled={submit.isPending}>{submit.isPending ? 'Sending…' : 'Send payment details'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A confirm step for an action that changes the plan. */
function ConfirmButton({ label, question, confirmLabel, dismissLabel = 'Keep it', onConfirm, pending }: { label: string; question: string; confirmLabel: string; dismissLabel?: string; onConfirm: () => void; pending: boolean }) {
  // null until first opened: the button takes the focus back after "Keep it", but not when the page loads.
  const [asking, setAsking] = useState<boolean | null>(null)
  const questionId = useId()
  if (!asking) return <Button type="button" variant="outline" size="lg" autoFocus={asking === false} onClick={() => setAsking(true)}>{label}</Button>
  return (
    <div role="group" aria-label={label} className="grid gap-3 rounded-md border border-border p-4">
      <p id={questionId} className="text-sm">{question}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="lg" disabled={pending} onClick={onConfirm}>{confirmLabel}</Button>
        <Button type="button" variant="outline" size="lg" autoFocus aria-describedby={questionId} onClick={() => setAsking(false)}>{dismissLabel}</Button>
      </div>
    </div>
  )
}

function PlanBody({ businessId, billing, suspended }: { businessId: string; billing: Billing; suspended: boolean }) {
  const queryClient = useQueryClient()
  const [openedAt] = useState(() => new Date())
  const [choosing, setChoosing] = useState<PlanOffer | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [note, setNote] = useState('')
  // The confirm step goes away with its buttons, so the focus moves to the plan it changed.
  // Pending until the plan is loaded again, so the same button cannot be used twice.
  const done = (message: string) => () => {
    setNote(message)
    heading.current?.focus()
    return queryClient.invalidateQueries({ queryKey: billingKey(businessId) })
  }
  const withdraw = useMutation({ mutationFn: (id: string) => withdrawPayment(businessId, id), onSuccess: done('Payment withdrawn.') })
  const cancel = useMutation({ mutationFn: () => cancelPlan(businessId), onSuccess: done('Cancelled. Your plan stays active until this period ends.') })
  const resume = useMutation({ mutationFn: () => resumePlan(businessId), onSuccess: done('Your plan continues.') })
  const trial = useStartTrial(businessId, done('Your free trial has started.'))
  // The result of the last action goes away when the next one starts. One still running keeps its button and its error.
  const clear = () => {
    for (const action of [withdraw, cancel, resume, trial]) if (!action.isPending) action.reset()
    setNote('')
  }
  const owner = billing.can_manage
  const compare = billing.plans.length > 1
  const pending = billing.pending_payment
  const sub = billing.current
  const actionError = [withdraw, cancel, resume, trial].find((m) => m.isError)?.error
  const freePhotos = billing.plans.find((plan) => plan.is_default)?.limits.portfolio_photos
  const cancelQuestion = `Your plan stays active ${sub?.current_period_end ? `until ${manilaDate(sub.current_period_end)}` : 'until the end of this period'}. `
    + `After that, photos over ${typeof freePhotos === 'number' ? freePhotos : 'the free plan limit'} and extra service areas are hidden, and saved replies and quotations can only be read. Nothing is deleted, and all of it comes back if you upgrade again. Cancel?`

  return (
    <div className="grid gap-10">
      <div>
        <CurrentPlan billing={billing} headingRef={heading} />
        <p role="status" className="mt-4 text-sm font-medium empty:mt-0">{note}</p>
      </div>
      {!owner && <p className="text-sm text-muted-foreground">Only the owner can change the plan.</p>}
      <FormAlert error={actionError ? withFieldMessage(actionError) : null} />

      {pending && (
        <section aria-labelledby="pending-heading" className="rounded-lg border border-border p-5">
          <h3 id="pending-heading" className="font-semibold">Waiting for confirmation</h3>
          <dl className="mt-2 grid gap-1 text-sm">
            <div><dt className="inline text-muted-foreground">Plan: </dt><dd className="inline">{pending.plan.name}</dd></div>
            <div><dt className="inline text-muted-foreground">Amount: </dt><dd className="inline tabular-nums">{pesoExact(pending.amount)}</dd></div>
            <div><dt className="inline text-muted-foreground">Paid with: </dt><dd className="inline">{METHOD_LABEL[pending.method] ?? pending.method}</dd></div>
            {pending.payer_reference && <div><dt className="inline text-muted-foreground">Reference: </dt><dd className="inline">{pending.payer_reference}</dd></div>}
          </dl>
          {owner && (
            <div className="mt-4">
              <ConfirmButton label="Withdraw" question={`Withdraw this payment? foreventsPh will not check it. If you already sent the money, keep it.${billing.plan_held && sub?.grace_ends_at && new Date(sub.grace_ends_at) < openedAt ? ' Your plan ends now if you withdraw.' : ''}`} confirmLabel="Yes, withdraw it" pending={withdraw.isPending} onConfirm={() => { clear(); withdraw.mutate(pending.id) }} />
            </div>
          )}
        </section>
      )}

      {owner && sub && !sub.granted && sub.status !== 'past_due' && (
        // The keys close the confirm step when the plan changes; an open one would ask the opposite question under the same click.
        sub.cancel_at_period_end
          ? <div key="keep"><ConfirmButton label="Keep my plan" question={`Keep ${sub.plan.name} after this period?`} confirmLabel="Yes, keep it" dismissLabel="Not now" pending={resume.isPending} onConfirm={() => { clear(); resume.mutate() }} /></div>
          : <div key="cancel"><ConfirmButton label="Cancel plan" question={cancelQuestion} confirmLabel="Yes, cancel at period end" pending={cancel.isPending} onConfirm={() => { clear(); cancel.mutate() }} /></div>
      )}

      <section aria-labelledby="plans-heading">
        <h3 id="plans-heading" className="text-lg font-medium">Plans</h3>
        {!billing.payment_instructions && <p className="mt-1 text-sm text-muted-foreground">{NOT_OPEN}</p>}
        {billing.payment_instructions && <p className="mt-1 text-sm text-muted-foreground">foreventsPh confirms each payment by hand after checking your reference number.</p>}
        {owner && suspended && billing.payment_instructions && <p className="mt-1 text-sm font-medium">You cannot pay for a plan while your business is suspended. Do not send money now.</p>}
        {owner && pending && billing.payment_instructions && <p className="mt-1 text-sm text-muted-foreground">Withdraw the payment that is waiting to choose another plan.</p>}
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {billing.plans.map((plan) => (
            <li key={plan.code} className={cn('flex flex-col rounded-lg border-2 p-5', CARD[plan.code] ?? 'border-border')}>
              <h4 className="text-lg font-semibold">{plan.name}</h4>
              <p className="mt-1 text-sm">
                <span className="text-2xl font-semibold tabular-nums">{pesoExact(plan.price_monthly)}</span> per month
                {plan.price_annual && <span className="block text-muted-foreground">or {pesoExact(plan.price_annual)} per year{annualSaving(plan)}</span>}
              </p>
              {plan.description && <p className="mt-2 text-sm text-muted-foreground">{plan.description}</p>}
              <PlanGroups rows={planRows(plan.limits)} className={cn('mt-4', compare && 'md:hidden')} />
              <div className="mt-auto grid gap-4 pt-4 empty:hidden">
                {plan.is_current && <p className="flex items-center gap-1.5 text-sm font-semibold"><CheckIcon aria-hidden="true" className="size-4" /> Your current plan</p>}
                {owner && !plan.is_default && !plan.offered && <p className="text-sm text-muted-foreground">This plan is not on sale, so you cannot pay for it or renew it.</p>}
                {billing.trial_offer?.plan === plan.name && !suspended && (
                  <div className="grid gap-1.5">
                    <TrialButton offer={billing.trial_offer} trial={trial} />
                    <p className="text-center text-sm text-muted-foreground">No payment details needed. It ends by itself.</p>
                  </div>
                )}
                {owner && plan.offered && billing.payment_instructions && !pending && !suspended && (
                  <Button type="button" size="lg" variant={plan.is_current || billing.trial_offer?.plan === plan.name ? 'outline' : 'default'} className="w-full" onClick={() => { clear(); setChoosing(plan) }}>
                    {isRenewal(plan, startInterval(plan, sub), sub) ? 'Pay to renew' : plan.is_current ? `Pay for ${plan.name}` : `Choose ${plan.name}`}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {compare && <PlanTable plans={billing.plans} className="mt-8 hidden md:table" />}
      </section>

      {billing.payments.length > 0 && (
        <section aria-labelledby="payments-heading">
          <h3 id="payments-heading" className="text-lg font-medium">Payment history</h3>
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {billing.payments.map((payment) => (
              <li key={payment.id} className="py-3 text-sm">
                <p className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{payment.plan.name} · {pesoExact(payment.amount)}</span>
                  <span>{PAYMENT_STATUS_LABEL[payment.status] ?? payment.status}</span>
                </p>
                <p className="text-muted-foreground">{manilaDate(payment.created_at)} · {METHOD_LABEL[payment.method] ?? payment.method}</p>
                {payment.status === 'failed' && payment.reject_reason && <p className="mt-1">Reason: {payment.reject_reason}</p>}
                {payment.refunded_amount && Number(payment.refunded_amount) > 0 && <p className="mt-1">Refunded {pesoExact(payment.refunded_amount)}{payment.refund_reason ? `: ${payment.refund_reason}` : ''}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {choosing && billing.payment_instructions && (
        <CheckoutDialog businessId={businessId} plan={choosing} current={sub} instructions={billing.payment_instructions} onClose={() => setChoosing(null)} headingRef={heading}
          onSent={() => { setChoosing(null); void done('Payment details sent. foreventsPh checks them and tells you when your plan starts.')() }} />
      )}
    </div>
  )
}

/** The Plan tab (WP-4.2): current plan, offered plans, manual payment and history. Members see it; only the owner acts. */
export function SupplierPlanPage() {
  const { active } = useActiveBusiness()
  const query = useQuery({ queryKey: billingKey(active?.id ?? ''), queryFn: () => fetchBilling(active!.id), enabled: !!active })
  if (!active) return <AddBusiness />

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">Plan</h2>
      {query.isPending ? <SkeletonCards label="Loading your plan…" count={2} lines={5} className="sm:grid-cols-2" />
        : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
          : <PlanBody businessId={active.id} billing={query.data} suspended={active.status === 'suspended'} />}
    </div>
  )
}

export default SupplierPlanPage

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'dafyn'
import { useRef, useState, type FormEvent, type Ref, type RefObject } from 'react'
import { HelpLink } from '@/components/help/help-link'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { ConfirmButton } from '@/components/supplier/confirm-button'
import { FeaturedWeeks } from '@/components/supplier/featured-weeks'
import { ReceiptButton } from '@/components/receipt-button'
import { PaymentFields } from '@/components/supplier/payment-fields'
import { PlanGroups, PlanRowList, PlanTable } from '@/components/supplier/plan-compare'
import { TrialButton } from '@/components/supplier/trial-button'
import { SkeletonCards } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useStartTrial } from '@/hooks/use-start-trial'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { cn } from '@/lib/utils'
import {
  annualOffer, billingKey, cancelPlan, checkout, fetchBilling, manilaDate, METHOD_LABEL, PAYMENT_STATUS_LABEL, paymentQrUrl, pesoExact, planRows, receiptUrl, resumePlan, withdrawPayment,
  type Billing, type CheckoutBody, type PlanOffer, type Subscription,
} from '@/lib/supplier/billing'

/** Looks only: prices, limits and features come from the server. A plan with another code gets the plain look. */
const CARD: Record<string, string> = { pro: 'border-primary' }

const NOT_OPEN = 'Paid plans are not open for payment yet.'

/** The year first where it saves money, with the full amount always beside the price per day. */
function PlanPrice({ plan }: { plan: PlanOffer }) {
  const year = annualOffer(plan)
  const amount = 'text-2xl font-semibold tabular-nums'
  if (!year) {
    return (
      <p className="mt-1 text-sm">
        <span className={amount}>{pesoExact(plan.price_monthly)}</span> per month
        {plan.price_annual && <span className="block text-muted-foreground">or {pesoExact(plan.price_annual)} per year</span>}
      </p>
    )
  }
  return (
    <div className="mt-1 grid gap-2 text-sm">
      <p><span className={amount}>{year.price}</span> per year, <span className="font-semibold text-brand-strong">{year.saving}</span></p>
      <p className="text-muted-foreground">About {year.perDay} a day, paid once a year. Paying monthly for a year costs {year.twelveMonths}.</p>
      <p>or <span className="font-semibold tabular-nums">{pesoExact(plan.price_monthly)}</span> per month</p>
    </div>
  )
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
      {/* With several plans the comparison below marks this one. */}
      {plan && billing.plans.length === 1 && (
        <>
          <h4 id="plan-includes" className="mt-4 text-sm font-medium">Your {plan.name} plan includes</h4>
          <PlanRowList rows={planRows(plan.limits).filter((row) => row.value !== false)} aria-labelledby="plan-includes" className="mt-2 sm:grid-cols-2" />
        </>
      )}
    </section>
  )
}

function CheckoutDialog({ businessId, plan, current, instructions, qr, onClose, onSent, headingRef }: { businessId: string; plan: PlanOffer; current: Subscription | null; instructions: string; qr: string | null; onClose: () => void; onSent: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  // One key per open dialog: a retry or double submit returns the same payment instead of a second one.
  const [key] = useState(() => crypto.randomUUID())
  const [interval, setBillingInterval] = useState(() => startInterval(plan, current))
  const [receipt, setReceipt] = useState<File | null>(null)
  const [reference, setReference] = useState('')
  const sent = useRef(false)
  const submit = useMutation({
    mutationFn: (picture: File) => checkout(businessId, { plan_code: plan.code, billing_interval: interval, receipt: picture, payer_reference: reference.trim(), idempotency_key: key }),
    onSuccess: () => { sent.current = true; onSent() },
  })
  const renewal = isRenewal(plan, interval, current)
  // A renewal keeps the price the supplier subscribed at.
  const priceOf = (value: Interval) => (current && isRenewal(plan, value, current) ? current.price_amount
    : value === 'annual' && plan.price_annual ? plan.price_annual : plan.price_monthly)
  const periodEnd = current?.current_period_end ? manilaDate(current.current_period_end) : null
  const [openedAt] = useState(() => new Date())
  const timeLeft = !!current?.current_period_end && new Date(current.current_period_end) > openedAt
  const onSubmit = (event: FormEvent) => { event.preventDefault(); if (receipt && !submit.isPending) submit.mutate(receipt) }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Once sent, the focus and the page move to the message above the plans, not back to the button that opened this. */}
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl" onCloseAutoFocus={(event) => { if (sent.current) { event.preventDefault(); headingRef.current?.focus() } }}>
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
          <PaymentFields amount={priceOf(interval)} instructions={instructions} qr={qr} receipt={receipt} onReceipt={(picture) => { if (submit.isError) submit.reset(); setReceipt(picture) }} reference={reference} onReference={setReference} />
          <FormAlert error={submit.isError ? withFieldMessage(submit.error) : null} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" size="lg" onClick={onClose}>Close</Button>
            <Button type="submit" size="lg" disabled={!receipt || submit.isPending}>{submit.isPending ? 'Sending…' : 'Send for approval'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
  const last = billing.payments[0]
  const refused = !pending && last?.status === 'failed' && !!last.reject_reason && openedAt.getTime() - new Date(last.created_at).getTime() < 30 * 86_400_000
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

      {/* Also in the history, far below: whoever paid must not miss it. */}
      {refused && (
        <div role="note" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-semibold">We could not confirm your last payment</p>
          <p className="mt-1 break-words">Reason: {last.reject_reason}</p>
          <p className="mt-1">If you did pay, check the reference number and send the payment again.</p>
        </div>
      )}

      {pending && (
        <section aria-labelledby="pending-heading" className="rounded-lg border border-border p-5">
          <h3 id="pending-heading" className="font-semibold">Waiting for confirmation</h3>
          <dl className="mt-2 grid gap-1 text-sm">
            <div><dt className="inline text-muted-foreground">Plan: </dt><dd className="inline">{pending.plan?.name}</dd></div>
            <div><dt className="inline text-muted-foreground">Amount: </dt><dd className="inline tabular-nums">{pesoExact(pending.amount)}</dd></div>
            <div><dt className="inline text-muted-foreground">Paid to: </dt><dd className="inline">{METHOD_LABEL[pending.method] ?? pending.method}</dd></div>
            {pending.payer_reference && <div><dt className="inline text-muted-foreground">Reference: </dt><dd className="inline">{pending.payer_reference}</dd></div>}
          </dl>
          {owner && (
            <div className="mt-4 flex flex-wrap items-start gap-3">
              {pending.has_receipt && <ReceiptButton src={receiptUrl(businessId, pending.id)} about={`${pending.plan?.name}, ${pesoExact(pending.amount)}`} className="h-11" />}
              <ConfirmButton label="Withdraw" question={`Withdraw this payment? foreventsPh will not check it. If you already sent the money, do not withdraw this payment.${billing.plan_held && sub?.grace_ends_at && new Date(sub.grace_ends_at) < openedAt ? ' Your plan ends now if you withdraw.' : ''}`} confirmLabel="Yes, withdraw it" pending={withdraw.isPending} onConfirm={() => { clear(); withdraw.mutate(pending.id) }} />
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
        {billing.payment_instructions && <p className="mt-1 text-sm text-muted-foreground">foreventsPh confirms each payment by hand after checking your receipt.</p>}
        <HelpLink to="pay-plan">How do I pay, and when does it start?</HelpLink>
        {owner && suspended && billing.payment_instructions && <p className="mt-1 text-sm font-medium">You cannot pay for a plan while your business is suspended. Do not send money now.</p>}
        {owner && pending && billing.payment_instructions && <p className="mt-1 text-sm text-muted-foreground">Withdraw the payment that is waiting to choose another plan.</p>}
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {billing.plans.map((plan) => (
            <li key={plan.code} className={cn('flex flex-col rounded-lg border-2 p-5', CARD[plan.code] ?? 'border-border')}>
              <h4 className="text-lg font-semibold">{plan.name}</h4>
              <PlanPrice plan={plan} />
              {plan.description && <p className="mt-2 text-sm text-muted-foreground">{plan.description}</p>}
              {!compare ? <PlanGroups rows={planRows(plan.limits)} className="mt-4" />
                // The table below has every row; the Free card would be empty without the first few.
                : plan.is_default && <PlanRowList rows={planRows(plan.limits).filter((row) => row.value !== false).slice(0, 4)} aria-label={`Included in ${plan.name}`} className="mt-4" />}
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
        {compare && <PlanTable plans={billing.plans} className="mt-8" />}
      </section>

      <FeaturedWeeks businessId={businessId} billing={billing} suspended={suspended} />

      {billing.payments.length > 0 && (
        <section aria-labelledby="payments-heading">
          <h3 id="payments-heading" className="text-lg font-medium">Payment history</h3>
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {billing.payments.map((payment) => (
              <li key={payment.id} className="py-3 text-sm">
                <p className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{payment.week ? `Featured week: ${payment.week.category.name}, ${payment.week.location.name}` : payment.plan?.name} · {pesoExact(payment.amount)}</span>
                  <span>{PAYMENT_STATUS_LABEL[payment.status] ?? payment.status}</span>
                </p>
                <p className="text-muted-foreground">{manilaDate(payment.created_at)} · {METHOD_LABEL[payment.method] ?? payment.method}</p>
                {payment.has_receipt && payment.id !== pending?.id && <ReceiptButton src={receiptUrl(businessId, payment.id)} about={`${payment.week ? 'Featured week' : payment.plan?.name}, ${pesoExact(payment.amount)}, ${manilaDate(payment.created_at)}`} className="mt-2 h-11" />}
                {payment.status === 'failed' && payment.reject_reason && <p className="mt-1">Reason: {payment.reject_reason}</p>}
                {payment.refunded_amount && Number(payment.refunded_amount) > 0 && <p className="mt-1">Refunded {pesoExact(payment.refunded_amount)}{payment.refund_reason ? `: ${payment.refund_reason}` : ''}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {choosing && billing.payment_instructions && (
        <CheckoutDialog businessId={businessId} plan={choosing} current={sub} instructions={billing.payment_instructions} qr={paymentQrUrl(businessId, billing)} onClose={() => setChoosing(null)} headingRef={heading}
          onSent={() => { setChoosing(null); void done('Receipt sent. foreventsPh checks it and tells you when your plan starts.')() }} />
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

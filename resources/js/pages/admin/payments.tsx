import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { BusinessPicker, type PickedBusiness } from '@/components/admin/business-picker'
import { controlClass, rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { SkeletonTable, Updating } from '@/components/skeletons'
import { MIN_REASON, ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { StatusChips } from '@/components/admin/status-chips'
import { QueueSearch } from '@/components/admin/queue-search'
import { FormAlert } from '@/components/auth/form-alert'
import { ReceiptButton } from '@/components/receipt-button'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { isFirstLoad } from '@/lib/keep-previous'
import { publicationReviewUrl } from '@/lib/admin/review-api'
import { toApiError, type ApiError } from '@/lib/api'
import { formatDate, formatDateTime, humanize } from '@/lib/admin/format'
import {
  adminIncomeKey, adminPaymentsKey, adminPlansKey, adminReceiptUrl, adminSubscriptionsKey, changeSubscription, confirmPayment, endSubscription, extendSubscription, getPaymentSummary, getPlans, grantSubscription,
  listPayments, listSubscriptions, METHOD_LABEL, peso, refundPayment, rejectPayment, type AdminPayment, type AdminSubscription, type PaymentFilter, type SubscriptionFilter,
} from '@/lib/admin/billing'
import { useListParams } from '@/lib/admin/use-list-params'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { toast } from '@/lib/toast'

const FILTERS = [['pending', 'Pending'], ['confirmed', 'Confirmed'], ['failed', 'Rejected'], ['refunded', 'Refunded'], ['refund_asked', 'Refund asked'], ['all', 'All']] as const satisfies (readonly [PaymentFilter, string])[]
const SUB_FILTERS = [['current', 'Current plans'], ['all', 'All, with ended plans']] as const satisfies (readonly [SubscriptionFilter, string])[]
const PAYMENT_STATUS: Record<AdminPayment['status'], string> = {
  pending: 'Pending', confirmed: 'Confirmed', failed: 'Rejected', refunded: 'Refunded', partially_refunded: 'Partly refunded', void: 'Withdrawn',
}
const PAYMENT_COLUMNS = [{ label: 'Business' }, { label: 'For' }, { label: 'Amount', align: 'right' as const }, { label: 'Method' }, { label: 'Reference' }, { label: 'Submitted' }, { label: 'Status' }, { label: 'Actions', srOnly: true }]
const SUB_COLUMNS = [{ label: 'Business' }, { label: 'Plan' }, { label: 'Status' }, { label: 'Period ends' }, { label: 'Given by admin' }, { label: 'Actions', srOnly: true }]
const cents = (value: string | null) => Math.round(Number(value ?? 0) * 100)
const WEEK_STATE: Record<NonNullable<AdminPayment['week']>['state'], string> = {
  waiting: 'Place held', rebook: 'Not booked: supplier chooses another week or a refund', booked: 'Booked', running: 'Showing now', ended: 'Over', closed: 'Place not used',
}
const bought = (payment: AdminPayment) => (payment.week ? 'featured week' : payment.plan?.name ?? 'plan')
const remaining = (payment: AdminPayment) => String((cents(payment.amount) - cents(payment.refunded_amount)) / 100)

/** Warns that this reference may be claimed twice. Never blocks: two banks can give the same reference. */
function SameReference({ payments }: { payments: AdminPayment['same_reference'] }) {
  if (payments.length === 0) return null
  return (
    <span className="block rounded-md border border-warning/30 bg-warning/5 px-2 py-1 text-sm font-medium break-words text-warning">
      Same reference as {payments.length === 1 ? 'another payment' : `${payments.length} other payments`}:
      {payments.map((other, index) => <span key={index} className="block font-normal">{other.supplier} · {PAYMENT_STATUS[other.status]} · {formatDate(other.created_at)}</span>)}
    </span>
  )
}
/** The review page exists for every business, also a suspended one. */
const business = (id: string, name: string) => <a href={publicationReviewUrl(id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-brand-strong underline">{name}</a>

type FieldsProps = {
  title: string; description: ReactNode; fieldLabel: string; min?: number; max?: number; step?: string; /** Choices instead of a number. */ options?: { value: string; label: string }[]; initial: string; confirmLabel: string
  destructive?: boolean; pending: boolean; error: ApiError | null; onConfirm: (value: string, reason: string, ticked: boolean) => void; onClose: () => void
  /** A box under the value, ticked at first. Shown, and counted as ticked, only for the values it applies to. */
  tick?: { label: string; hint: string; applies: (value: string) => boolean }
}

/** A number or a choice, and a reason, all required (refund amount, extra days, another plan). */
function FieldsForm({ title, description, fieldLabel, min = 0, max = Infinity, step, options, initial, confirmLabel, destructive, pending, error, onConfirm, onClose, tick }: FieldsProps) {
  const id = useId()
  const [value, setValue] = useState(initial)
  const [reason, setReason] = useState('')
  const [ticked, setTicked] = useState(true)
  const tickable = !!tick?.applies(value)
  const missing = reason.trim().length < MIN_REASON || value === '' || (!options && (Number(value) < min || Number(value) > max))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!missing) onConfirm(value, reason.trim(), tickable && ticked)
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={`${id}-n`} className="font-medium">{fieldLabel}</label>
        {options ? (
          <select id={`${id}-n`} required value={value} onChange={(event) => setValue(event.target.value)} className={controlClass}>
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        ) : (
          <Input id={`${id}-n`} type="number" inputMode="decimal" min={min} max={max} step={step} required value={value} onChange={(event) => setValue(event.target.value)} />
        )}
      </div>
      {tick && tickable && (
        <div className="text-sm">
          <label className="flex min-h-11 items-center gap-3 font-medium">
            <input type="checkbox" checked={ticked} onChange={(event) => setTicked(event.target.checked)} aria-describedby={`${id}-tick`} className="size-5 accent-primary" />
            {tick.label}
          </label>
          <p id={`${id}-tick`} className="text-muted-foreground">{tick.hint}</p>
        </div>
      )}
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={`${id}-r`} className="font-medium">Reason</label>
        <textarea id={`${id}-r`} value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby={`${id}-hint`} required minLength={MIN_REASON} maxLength={255} rows={3} className={textareaClass} />
        <p id={`${id}-hint`} className="text-muted-foreground">Use at least {MIN_REASON} characters.</p>
      </div>
      <FormAlert error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" disabled={pending} onClick={onClose}>Cancel</Button>
        <Button type="submit" size="lg" variant={destructive ? 'destructive' : 'default'} disabled={pending || missing}>{pending ? 'Saving…' : confirmLabel}</Button>
      </DialogFooter>
    </form>
  )
}

function FieldsDialog({ open, ...form }: FieldsProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value && !form.pending) form.onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md"><FieldsForm {...form} /></DialogContent>
    </Dialog>
  )
}

/** `canAdjust`: refunds and changes to a plan by hand are for super admins (`payments.adjust`, BR-237); the API checks it. */
type SectionProps = { canAdjust: boolean }
type PaymentAction = { payment: AdminPayment; action: 'confirm' } | { payment: AdminPayment; action: 'reject' } | { payment: AdminPayment; action: 'refund'; key: string }

function PaymentsSection({ canAdjust }: SectionProps) {
  const client = useQueryClient()
  const { params, page, change, filter } = useListParams()
  const status = FILTERS.find(([value]) => value === params.get('status'))?.[0] ?? 'pending'
  const q = params.get('q') ?? ''
  const query = useQuery({ queryKey: [...adminPaymentsKey, status, q, page], queryFn: () => listPayments(status, q, page), placeholderData: keepPreviousData })
  const [open, setOpen] = useState<PaymentAction | null>(null)
  const act = useMutation({
    mutationFn: ({ target, text, amount, takeBack = false, reference, checked }: { target: PaymentAction; text: string; amount?: string; takeBack?: boolean; reference?: string; checked?: boolean }) =>
      target.action === 'confirm' ? confirmPayment(target.payment.id, text, reference, checked)
        : target.action === 'reject' ? rejectPayment(target.payment.id, text)
          : refundPayment(target.payment.id, { amount: amount ?? '', reason: text, idempotency_key: target.key, take_back: takeBack }),
    onSuccess: (payment, { target }) => {
      setOpen(null)
      toast(`${target.action === 'confirm' ? 'Confirmed' : target.action === 'reject' ? 'Rejected' : 'Refunded'} the ${bought(payment)} payment from ${payment.supplier.name}.`)
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminPaymentsKey })
      void client.invalidateQueries({ queryKey: adminSubscriptionsKey })
    },
  })
  const [openedAt, setOpenedAt] = useState(0)
  // The number on the receipt, when the supplier typed none: it shows whether one receipt is used twice.
  const [reference, setReference] = useState('')
  const needsReference = open?.action === 'confirm' && !open.payment.payer_reference
  // The server found this number on another payment: confirming again says the admin compared both.
  const usedBefore = needsReference && act.isError && toApiError(act.error).code === 'REFERENCE_USED' && act.variables?.reference === reference.trim()
  const start = (target: PaymentAction) => {
    act.reset()
    setReference('')
    setOpen(target)
    setOpenedAt(Date.now())
  }
  const takeBackEnds = open?.payment.take_back_ends_at
  const week = open?.payment.week
  const who = open && <span className="mb-1 block font-medium text-foreground">{open.payment.supplier.name} · {bought(open.payment)} · {peso(open.payment.amount)}</span>

  return (
    // The list below waits for the first answer here: its length is unknown, so it would jump.
    <section aria-labelledby="payments-heading" data-loading={query.isPending || undefined} className="grid grid-cols-1 gap-4 data-loading:[&+*]:hidden">
      <h2 id="payments-heading" className="sr-only">Payments</h2>
      <StatusChips label="Payment status" value={status} options={FILTERS} onChange={(value) => filter({ status: value })} />
      <FilterBar>
        <FilterField label="Reference or business"><QueueSearch value={q} onSearch={(text) => filter({ q: text })} /></FilterField>
      </FilterBar>
      {isFirstLoad(query) && <SkeletonTable label="Loading payments…" columns={PAYMENT_COLUMNS} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState action={q ? <Button variant="outline" className="h-11" onClick={() => filter({ q: '' })}>Clear the search</Button> : undefined}>{q ? `No payments match “${q}” with this status.` : status === 'pending' ? 'No payments waiting for review.' : 'No payments with this status.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Payments" columns={PAYMENT_COLUMNS}>
            {query.data.data.map((payment) => (
              <Row key={payment.id}>
                <RowHeader>{business(payment.supplier.id, payment.supplier.name)}</RowHeader>
                <Cell label="For">
                  {payment.week ? (
                    <span className="grid gap-0.5">
                      <span>Featured week</span>
                      <span>{payment.week.category.name}, {payment.week.location.name}</span>
                      <span className="text-muted-foreground">{formatDate(payment.week.starts_on)} – {formatDate(payment.week.ends_on)}</span>
                      <span className="text-muted-foreground">{WEEK_STATE[payment.week.state]}</span>
                      {payment.week.refund_requested && <span className="font-medium">Refund asked</span>}
                    </span>
                  ) : `${payment.plan?.name} · ${payment.billing_interval === 'annual' ? 'Annual' : 'Monthly'}`}
                </Cell>
                <Cell label="Amount" align="right">{peso(payment.amount)}{payment.refunded_amount && cents(payment.refunded_amount) > 0 && <span className="block text-muted-foreground">Refunded {peso(payment.refunded_amount)}</span>}</Cell>
                <Cell label="Method">{METHOD_LABEL[payment.method]}</Cell>
                <Cell label="Reference">
                  <span className="grid min-w-0 gap-1">
                    <span className="break-all">{payment.payer_reference ?? '—'}</span>
                    {payment.has_receipt && <ReceiptButton src={adminReceiptUrl(payment.id)} about={`${payment.supplier.name}, ${bought(payment)}, ${peso(payment.amount)}`} className={rowButtonClass} />}
                    <SameReference payments={payment.same_reference} />
                  </span>
                </Cell>
                <Cell label="Submitted">{formatDateTime(payment.created_at)}</Cell>
                <Cell label="Status" className="max-w-xs">
                  <span className="grid min-w-0 gap-1 break-words">
                    <StatusPill status={payment.status === 'failed' ? 'rejected' : payment.status} label={PAYMENT_STATUS[payment.status]} />
                    {payment.reject_reason && <span className="text-muted-foreground">{payment.reject_reason}</span>}
                    {payment.confirmed_at && <span className="text-muted-foreground">Confirmed {formatDateTime(payment.confirmed_at)}</span>}
                    {payment.notes && <span className="text-muted-foreground">Note: {payment.notes}</span>}
                    {payment.refund_reason && <span className="text-muted-foreground">Refund reason: {payment.refund_reason}</span>}
                  </span>
                </Cell>
                <ActionsCell>
                  {payment.status === 'pending' && (
                    <>
                      <Button size="sm" className={rowButtonClass} onClick={() => start({ payment, action: 'confirm' })} aria-label={`Confirm payment from ${payment.supplier.name}`}>Confirm</Button>
                      <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => start({ payment, action: 'reject' })} aria-label={`Reject payment from ${payment.supplier.name}`}>Reject</Button>
                    </>
                  )}
                  {canAdjust && (payment.status === 'confirmed' || payment.status === 'partially_refunded') && (
                    // One key per opened dialog: a retry after a lost response reuses it, so the refund is recorded once.
                    <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => start({ payment, action: 'refund', key: crypto.randomUUID() })} aria-label={`Refund payment from ${payment.supplier.name}`}>Refund</Button>
                  )}
                </ActionsCell>
              </Row>
            ))}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['payment', 'payments']} onPage={(next) => change({ page: String(next) })} />}
      <ReasonDialog
        open={open?.action === 'confirm' || open?.action === 'reject'}
        title={open?.action === 'reject' ? 'Reject payment' : 'Confirm payment'}
        description={<>{who}{open?.action === 'reject' ? 'The supplier sees this reason and can pay again.' : `${!week ? 'The plan starts or renews' : week.state === 'waiting' ? 'The week is booked' : 'The week has already started, so the supplier chooses another week or a refund'}${week && week.state !== 'waiting' ? '. The supplier' : ' and the supplier'} is told. Only admins see the note.`}
          {open?.action === 'confirm' && open.payment.same_reference.length > 0 && (
            <span className="mt-3 block"><SameReference payments={open.payment.same_reference} />Confirm only if this money arrived separately.</span>
          )}</>}
        extra={needsReference && (
          <label className="grid gap-1.5 text-sm"><span className="font-medium">Reference number on the receipt</span>
            <input value={reference} onChange={(event) => setReference(event.target.value)} required maxLength={120} autoComplete="off" className={controlClass} />
          </label>
        )}
        blocked={needsReference && !reference.trim()}
        label={open?.action === 'reject' ? 'Reason' : 'Note (optional)'}
        required={open?.action === 'reject'}
        maxLength={open?.action === 'reject' ? 255 : 1000}
        confirmLabel={open?.action === 'reject' ? 'Reject payment' : usedBefore ? 'I compared both, confirm' : 'Confirm payment'}
        destructive={open?.action === 'reject'}
        pending={act.isPending}
        error={act.isError ? withFieldMessage(act.error) : null}
        onConfirm={(text) => open && act.mutate({ target: open, text, reference: needsReference ? reference.trim() : undefined, checked: usedBefore })}
        onClose={() => setOpen(null)}
      />
      <FieldsDialog
        key={open?.action === 'refund' ? open.key : 'none'}
        open={open?.action === 'refund'}
        title="Refund payment"
        description={<>{who}Send the money back first, then record it here. The supplier is told. {week ? (week.state === 'booked' ? 'Refund the full amount to cancel this week.' : Number(week.suggested_refund) > 0 ? 'The amount below is what the supplier lost.' : 'This week ran or is running: a refund does not end it.') : takeBackEnds ? 'The plan stays as it is unless you take the time back.' : 'A refund does not end the plan; use End now for that.'}</>}
        fieldLabel={open ? `Amount (₱, at most ${peso(remaining(open.payment))})` : 'Amount'}
        min={0.01}
        max={open ? Number(remaining(open.payment)) : 0}
        step="0.01"
        initial={!open ? '' : week && Number(week.suggested_refund) > 0 ? String(Number(week.suggested_refund)) : remaining(open.payment)}
        confirmLabel="Record refund"
        destructive
        pending={act.isPending}
        error={act.isError ? withFieldMessage(act.error) : null}
        tick={open && takeBackEnds ? {
          label: 'Take back the time it paid for',
          hint: Date.parse(takeBackEnds) > openedAt ? `The plan then ends on ${formatDate(takeBackEnds)}.` : 'The plan ends today.',
          applies: (amount) => cents(amount) === cents(remaining(open.payment)),
        } : undefined}
        onConfirm={(amount, text, takeBack) => open && act.mutate({ target: open, text, amount, takeBack })}
        onClose={() => setOpen(null)}
      />
    </section>
  )
}

/** Gives a plan without payment, in a dialog so the page stays short. */
function GrantForm({ onDone }: { onDone: () => void }) {
  const client = useQueryClient()
  const plans = useQuery({ queryKey: adminPlansKey, queryFn: getPlans })
  const paid = plans.data?.plans.filter((plan) => !plan.is_default && plan.is_active) ?? []
  const [supplier, setSupplier] = useState<PickedBusiness | null>(null)
  const [form, setForm] = useState({ plan_code: '', days: '30', reason: '' })
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }))
  const grant = useMutation({
    mutationFn: () => grantSubscription({ supplier: supplier?.slug ?? '', plan_code: form.plan_code || paid[0]?.code || '', days: Number(form.days), reason: form.reason.trim() }),
    onSuccess: (subscription) => {
      onDone()
      toast(`Gave ${subscription.plan.name} to ${subscription.supplier?.name ?? 'the business'}.`)
      void client.invalidateQueries({ queryKey: adminSubscriptionsKey })
    },
  })
  return (
    <form onSubmit={(event) => { event.preventDefault(); grant.mutate() }} aria-label="Give a plan" className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Give a plan</DialogTitle>
        <DialogDescription>Free of charge, for a business without a plan.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><BusinessPicker id="grant-business" value={supplier} onChange={(next) => { grant.reset(); setSupplier(next) }} /></div>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Plan</span>
          <select value={form.plan_code || paid[0]?.code || ''} required onChange={(event) => set({ plan_code: event.target.value })} className={controlClass}>
            {paid.map((plan) => <option key={plan.code} value={plan.code}>{plan.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Days</span>
          <Input type="number" inputMode="numeric" min={1} max={366} step={1} required value={form.days} onChange={(event) => set({ days: event.target.value })} />
        </label>
        <label className="grid gap-1.5 text-sm sm:col-span-2">
          <span className="font-medium">Reason</span>
          <Input value={form.reason} placeholder={`At least ${MIN_REASON} characters`} required minLength={MIN_REASON} maxLength={255} onChange={(event) => set({ reason: event.target.value })} />
        </label>
      </div>
      {plans.isError && <FormAlert error={toApiError(plans.error)} onRetry={() => void plans.refetch()} />}
      <FormAlert error={grant.isError ? withFieldMessage(grant.error) : null} />
      <div><Button type="submit" size="lg" className="h-11" disabled={grant.isPending || !supplier || paid.length === 0 || form.reason.trim().length < MIN_REASON}>{grant.isPending ? 'Saving…' : 'Give plan'}</Button></div>
    </form>
  )
}

const isCurrent = (subscription: AdminSubscription) => subscription.status === 'active' || subscription.status === 'past_due'
type SubscriptionAction = 'extend' | 'change' | 'end'

function SubscriptionsSection({ canAdjust }: SectionProps) {
  const client = useQueryClient()
  // Two lists share this page, so the second has its own keys in the URL.
  const { params, change } = useListParams()
  const q = params.get('sub_q') ?? ''
  const status = params.get('sub_status') === 'all' ? 'all' : 'current'
  const page = Math.max(1, Math.trunc(Number(params.get('sub_page'))) || 1)
  const filter = (changes: Record<string, string>) => change({ sub_page: '', ...changes }, { replace: true })
  const query = useQuery({ queryKey: [...adminSubscriptionsKey, status, q, page], queryFn: () => listSubscriptions(status, q, page), placeholderData: keepPreviousData })
  const plans = useQuery({ queryKey: adminPlansKey, queryFn: getPlans, enabled: canAdjust })
  const others = (subscription: AdminSubscription) => plans.data?.plans.filter((plan) => !plan.is_default && plan.is_active && plan.code !== subscription.plan.code) ?? []
  const [open, setOpen] = useState<{ subscription: AdminSubscription; action: SubscriptionAction } | null>(null)
  const act = useMutation({
    mutationFn: ({ subscription, action, reason, value = '' }: { subscription: AdminSubscription; action: SubscriptionAction; reason: string; /** Days or a plan code. */ value?: string }) =>
      action === 'extend' ? extendSubscription(subscription.id, Number(value), reason)
        : action === 'change' ? changeSubscription(subscription.id, value, reason)
          : endSubscription(subscription.id, reason),
    onSuccess: (subscription, { action }) => {
      setOpen(null)
      const name = subscription.supplier?.name ?? 'the business'
      toast(action === 'extend' ? `Extended ${name} to ${formatDate(subscription.current_period_end)}.`
        : action === 'change' ? `Changed ${name} to ${subscription.plan.name} until ${formatDate(subscription.current_period_end)}.`
          : `Ended the ${subscription.plan.name} plan of ${name}.`)
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminSubscriptionsKey })
      // A payment says when the plan would end if its time were taken back.
      void client.invalidateQueries({ queryKey: adminPaymentsKey })
    },
  })
  const start = (subscription: AdminSubscription, action: SubscriptionAction) => {
    act.reset()
    setOpen({ subscription, action })
  }
  const who = open && <span className="mb-1 block font-medium text-foreground">{open.subscription.supplier?.name} · {open.subscription.plan.name}</span>

  return (
    <section aria-labelledby="subscriptions-heading" className="grid grid-cols-1 gap-4">
      <h2 id="subscriptions-heading" className="text-lg font-semibold">Subscriptions</h2>
      <StatusChips label="Show" value={status} options={SUB_FILTERS} onChange={(value) => filter({ sub_status: value === 'all' ? value : '' })} />
      <FilterBar>
        <FilterField label="Business name"><QueueSearch value={q} onSearch={(text) => filter({ sub_q: text })} /></FilterField>
      </FilterBar>
      {isFirstLoad(query) && <SkeletonTable label="Loading subscriptions…" columns={canAdjust ? SUB_COLUMNS : SUB_COLUMNS.slice(0, -1)} rows={3} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState action={q ? <Button variant="outline" className="h-11" onClick={() => filter({ sub_q: '' })}>Clear the search</Button> : undefined}>{q ? (status === 'all' ? 'No subscription for this name.' : 'No current subscription for this name.') : 'No business is on a paid plan yet.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption={status === 'all' ? 'All subscriptions' : 'Current subscriptions'} columns={canAdjust ? SUB_COLUMNS : SUB_COLUMNS.slice(0, -1)}>
            {query.data.data.map((subscription) => {
              const name = subscription.supplier?.name ?? 'Business'
              return (
                <Row key={subscription.id}>
                  <RowHeader>{subscription.supplier ? business(subscription.supplier.id, name) : name}</RowHeader>
                  <Cell label="Plan">{subscription.plan.name}</Cell>
                  <Cell label="Status">
                    <span className="grid gap-1">
                      <StatusPill status={subscription.status === 'past_due' ? 'pending' : subscription.status} label={humanize(subscription.status)} />
                      {isCurrent(subscription) && subscription.cancel_at_period_end && <span className="text-muted-foreground">Ends at period end</span>}
                    </span>
                  </Cell>
                  <Cell label="Period ends">{subscription.current_period_end ? formatDate(subscription.current_period_end) : '—'}{subscription.ended_at && <span className="block text-muted-foreground">Ended {formatDate(subscription.ended_at)}</span>}{isCurrent(subscription) && subscription.grace_ends_at && <span className="block text-muted-foreground">Grace to {formatDate(subscription.grace_ends_at)}</span>}</Cell>
                  <Cell label="Given by admin">{subscription.trial ? 'Free trial' : subscription.granted ? 'Yes' : 'No'}</Cell>
                  {canAdjust && <ActionsCell>{isCurrent(subscription) && <>
                    {others(subscription).length > 0 && <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => start(subscription, 'change')} aria-label={`Change plan of ${name}`}>Change plan</Button>}
                    <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => start(subscription, 'extend')} aria-label={`Extend ${name}`}>Extend</Button>
                    <Button size="sm" variant="destructive" className={rowButtonClass} onClick={() => start(subscription, 'end')} aria-label={`End now: plan of ${name}`}>End now</Button>
                  </>}</ActionsCell>}
                </Row>
              )
            })}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['subscription', 'subscriptions']} onPage={(next) => change({ sub_page: String(next) })} />}
      <FieldsDialog
        key={open?.action === 'extend' ? open.subscription.id : 'none'}
        open={open?.action === 'extend'}
        title="Extend plan"
        description={<>{who}Adds days to the current period. The supplier is not charged.</>}
        fieldLabel="Days to add"
        min={1}
        max={366}
        step="1"
        initial="30"
        confirmLabel="Extend"
        pending={act.isPending}
        error={act.isError ? withFieldMessage(act.error) : null}
        onConfirm={(days, reason) => open && act.mutate({ ...open, reason, value: days })}
        onClose={() => setOpen(null)}
      />
      <FieldsDialog
        key={open?.action === 'change' ? `change-${open.subscription.id}` : 'no-change'}
        open={open?.action === 'change'}
        title="Change plan"
        description={<>{who}Starts now and keeps the same end date. The supplier is told and not charged, and no money is refunded. On a smaller plan, photos and service areas over its limits are hidden, and extra editors can only view.</>}
        fieldLabel="New plan"
        options={open ? others(open.subscription).map((plan) => ({ value: plan.code, label: plan.name })) : []}
        initial={(open && others(open.subscription)[0]?.code) ?? ''}
        confirmLabel="Change plan"
        pending={act.isPending}
        error={act.isError ? withFieldMessage(act.error) : null}
        onConfirm={(code, reason) => open && act.mutate({ ...open, reason, value: code })}
        onClose={() => setOpen(null)}
      />
      <ReasonDialog
        open={open?.action === 'end'}
        title="End plan now"
        description={<>{who}The business goes back to the free plan at once and the supplier is told. Photos and service areas over the free limits are hidden, and extra editors can only view. No money is refunded.</>}
        label="Reason"
        confirmLabel="End plan now"
        destructive
        pending={act.isPending}
        error={act.isError ? withFieldMessage(act.error) : null}
        onConfirm={(reason) => open && act.mutate({ ...open, reason })}
        onClose={() => setOpen(null)}
      />
    </section>
  )
}

const INCOME_COLUMNS = [{ label: 'Month' }, { label: 'Paid', align: 'right' as const }, { label: 'Refunded', align: 'right' as const }, { label: 'Total', align: 'right' as const }, { label: 'From featured weeks', align: 'right' as const }]
const monthName = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Confirmed payments minus refunds per Manila month (WP-4.7). */
function IncomeSection() {
  const query = useQuery({ queryKey: adminIncomeKey, queryFn: getPaymentSummary })
  return (
    <section aria-labelledby="income-heading" className="grid grid-cols-1 gap-4">
      <div>
        <h2 id="income-heading" className="text-lg font-semibold">Income per month</h2>
        <p className="text-sm text-muted-foreground">Plans and featured weeks. Not a tax document.</p>
      </div>
      {query.isPending && <SkeletonTable label="Loading income…" columns={INCOME_COLUMNS} rows={3} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && query.data.length > 0 && (
        <DataTable caption="Income per month" columns={INCOME_COLUMNS}>
          {query.data.map(({ month, paid, refunded, total, featured }) => (
            <Row key={month}>
              <RowHeader>{monthName.format(new Date(`${month}-01T00:00:00Z`))}</RowHeader>
              <Cell label="Paid" align="right">{peso(paid)}</Cell>
              <Cell label="Refunded" align="right">{peso(refunded)}</Cell>
              <Cell label="Total" align="right">{peso(total)}</Cell>
              <Cell label="From featured weeks" align="right">{peso(featured)}</Cell>
            </Row>
          ))}
        </DataTable>
      )}
    </section>
  )
}

/** Manual payments (WP-4.2, OD-06) and current subscriptions. Every action is audited. */
export function AdminPaymentsPage() {
  usePageTitle('Payments')
  const [giving, setGiving] = useState(false)
  const { data: me } = useMe()
  const canAdjust = me?.permissions.includes('payments.adjust') ?? false
  return (
    <AdminPage title="Payments" intro={`Confirm a payment only after the money is in the foreventsPh account.${me && !canAdjust ? ' Only a super admin can refund, or give, change, extend or end a plan.' : ''}`}
      actions={canAdjust && <Button size="lg" variant="outline" onClick={() => setGiving(true)}>Give a plan</Button>}
    >
      <PaymentsSection canAdjust={canAdjust} />
      <div className="grid grid-cols-1 gap-8">
        <SubscriptionsSection canAdjust={canAdjust} />
        <IncomeSection />
      </div>
      <Dialog open={giving} onOpenChange={setGiving}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><GrantForm onDone={() => setGiving(false)} /></DialogContent>
      </Dialog>
    </AdminPage>
  )
}

export default AdminPaymentsPage

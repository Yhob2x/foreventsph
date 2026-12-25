import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { BusinessPicker, type PickedBusiness } from '@/components/admin/business-picker'
import { controlClass, rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Notice, Pagination } from '@/components/admin/list-states'
import { SkeletonTable, Updating } from '@/components/skeletons'
import { MIN_REASON, ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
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
  adminPaymentsKey, adminPlansKey, adminSubscriptionsKey, changeSubscription, confirmPayment, endSubscription, extendSubscription, getPlans, grantSubscription,
  listPayments, listSubscriptions, METHOD_LABEL, peso, refundPayment, rejectPayment, type AdminPayment, type AdminSubscription, type PaymentFilter, type SubscriptionFilter,
} from '@/lib/admin/billing'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { cn } from '@/lib/utils'

const FILTERS: { value: PaymentFilter; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'failed', label: 'Rejected' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'all', label: 'All' },
]
const PAYMENT_STATUS: Record<AdminPayment['status'], string> = {
  pending: 'Pending', confirmed: 'Confirmed', failed: 'Rejected', refunded: 'Refunded', partially_refunded: 'Partly refunded', void: 'Withdrawn',
}
const PAYMENT_COLUMNS = [{ label: 'Business' }, { label: 'Plan' }, { label: 'Amount', align: 'right' as const }, { label: 'Method' }, { label: 'Reference' }, { label: 'Submitted' }, { label: 'Status' }, { label: 'Actions', srOnly: true }]
const SUB_COLUMNS = [{ label: 'Business' }, { label: 'Plan' }, { label: 'Status' }, { label: 'Period ends' }, { label: 'Given by admin' }, { label: 'Actions', srOnly: true }]
const cents = (value: string | null) => Math.round(Number(value ?? 0) * 100)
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
const business = (id: string, name: string) => <a href={publicationReviewUrl(id)} target="_blank" rel="noreferrer" className="font-medium text-brand-strong underline">{name}</a>

type FieldsProps = {
  title: string; description: ReactNode; fieldLabel: string; min?: number; max?: number; step?: string; /** Choices instead of a number. */ options?: { value: string; label: string }[]; initial: string; confirmLabel: string
  destructive?: boolean; pending: boolean; error: ApiError | null; onConfirm: (value: string, reason: string) => void; onClose: () => void
}

/** A number or a choice, and a reason, all required (refund amount, extra days, another plan). */
function FieldsForm({ title, description, fieldLabel, min = 0, max = Infinity, step, options, initial, confirmLabel, destructive, pending, error, onConfirm, onClose }: FieldsProps) {
  const id = useId()
  const [value, setValue] = useState(initial)
  const [reason, setReason] = useState('')
  const missing = reason.trim().length < MIN_REASON || value === '' || (!options && (Number(value) < min || Number(value) > max))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!missing) onConfirm(value, reason.trim())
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
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={`${id}-r`} className="font-medium">Reason</label>
        <textarea id={`${id}-r`} value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby={`${id}-hint`} required minLength={MIN_REASON} maxLength={255} rows={3} className={textareaClass} />
        <p id={`${id}-hint`} className="text-muted-foreground">Use at least {MIN_REASON} characters.</p>
      </div>
      <FormAlert error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" onClick={onClose}>Cancel</Button>
        <Button type="submit" size="lg" variant={destructive ? 'destructive' : 'default'} disabled={pending || missing}>{pending ? 'Saving…' : confirmLabel}</Button>
      </DialogFooter>
    </form>
  )
}

function FieldsDialog({ open, ...form }: FieldsProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) form.onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md"><FieldsForm {...form} /></DialogContent>
    </Dialog>
  )
}

/** `canAdjust`: refunds and changes to a plan by hand are for super admins (`payments.adjust`, BR-237); the API checks it. */
type SectionProps = { canAdjust: boolean; onDone: (message: string) => void }
type PaymentAction = { payment: AdminPayment; action: 'confirm' } | { payment: AdminPayment; action: 'reject' } | { payment: AdminPayment; action: 'refund'; key: string }

function PaymentsSection({ canAdjust, onDone }: SectionProps) {
  const client = useQueryClient()
  const [status, setStatus] = useState<PaymentFilter>('pending')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: [...adminPaymentsKey, status, q, page], queryFn: () => listPayments(status, q, page), placeholderData: keepPreviousData })
  const [open, setOpen] = useState<PaymentAction | null>(null)
  const act = useMutation({
    mutationFn: ({ target, text, amount }: { target: PaymentAction; text: string; amount?: string }) =>
      target.action === 'confirm' ? confirmPayment(target.payment.id, text)
        : target.action === 'reject' ? rejectPayment(target.payment.id, text)
          : refundPayment(target.payment.id, { amount: amount ?? '', reason: text, idempotency_key: target.key }),
    onSuccess: (payment, { target }) => {
      setOpen(null)
      onDone(`${target.action === 'confirm' ? 'Confirmed' : target.action === 'reject' ? 'Rejected' : 'Refunded'} the ${payment.plan.name} payment from ${payment.supplier.name}.`)
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminPaymentsKey })
      void client.invalidateQueries({ queryKey: adminSubscriptionsKey })
    },
  })
  const start = (target: PaymentAction) => {
    act.reset()
    setOpen(target)
  }
  const who = open && <span className="mb-1 block font-medium text-foreground">{open.payment.supplier.name} · {open.payment.plan.name} · {peso(open.payment.amount)}</span>

  return (
    // The list below waits for the first answer here: its length is unknown, so it would jump.
    <section aria-labelledby="payments-heading" data-loading={query.isPending || undefined} className="grid gap-4 data-loading:[&+*]:hidden">
      <h2 id="payments-heading" className="sr-only">Payments</h2>
      <div role="group" aria-label="Payment status" className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button key={item.value} type="button" aria-pressed={status === item.value} onClick={() => { setStatus(item.value); setPage(1) }}
            className={cn('min-h-11 rounded-full border px-4 text-sm font-semibold', status === item.value ? 'border-foreground bg-foreground text-background' : 'border-border hover:bg-muted')}>
            {item.label}
          </button>
        ))}
      </div>
      <form role="search" aria-label="Payments" onSubmit={(event) => { event.preventDefault(); setQ(String(new FormData(event.currentTarget).get('q') ?? '').trim()); setPage(1) }}>
        <FilterBar>
          <FilterField label="Reference or business"><Input name="q" type="search" maxLength={100} defaultValue={q} /></FilterField>
          <Button type="submit" variant="outline" className="h-11">Search</Button>
        </FilterBar>
      </form>
      {isFirstLoad(query) && <SkeletonTable label="Loading payments…" columns={PAYMENT_COLUMNS} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>{q ? `No payments match “${q}” with this status.` : status === 'pending' ? 'No payments waiting for review.' : 'No payments with this status.'}</EmptyState>}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <DataTable caption="Plan payments" columns={PAYMENT_COLUMNS}>
            {query.data.data.map((payment) => (
              <Row key={payment.id}>
                <RowHeader>{business(payment.supplier.id, payment.supplier.name)}</RowHeader>
                <Cell label="Plan">{payment.plan.name} · {payment.billing_interval === 'annual' ? 'Annual' : 'Monthly'}</Cell>
                <Cell label="Amount" align="right">{peso(payment.amount)}{payment.refunded_amount && cents(payment.refunded_amount) > 0 && <span className="block text-muted-foreground">Refunded {peso(payment.refunded_amount)}</span>}</Cell>
                <Cell label="Method">{METHOD_LABEL[payment.method]}</Cell>
                <Cell label="Reference">
                  <span className="grid min-w-0 gap-1">
                    <span className="break-all">{payment.payer_reference ?? '—'}</span>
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
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['payment', 'payments']} onPage={setPage} />}
      <ReasonDialog
        open={open?.action === 'confirm' || open?.action === 'reject'}
        title={open?.action === 'reject' ? 'Reject payment' : 'Confirm payment'}
        description={<>{who}{open?.action === 'reject' ? 'The supplier sees this reason and can pay again.' : 'The plan starts or renews and the supplier is told. Only admins see the note.'}
          {open?.action === 'confirm' && open.payment.same_reference.length > 0 && (
            <span className="mt-3 block"><SameReference payments={open.payment.same_reference} />Confirm only if this money arrived separately.</span>
          )}</>}
        label={open?.action === 'reject' ? 'Reason' : 'Note (optional)'}
        required={open?.action === 'reject'}
        maxLength={open?.action === 'reject' ? 255 : 1000}
        confirmLabel={open?.action === 'reject' ? 'Reject payment' : 'Confirm payment'}
        destructive={open?.action === 'reject'}
        pending={act.isPending}
        error={act.isError ? withFieldMessage(act.error) : null}
        onConfirm={(text) => open && act.mutate({ target: open, text })}
        onClose={() => setOpen(null)}
      />
      <FieldsDialog
        key={open?.action === 'refund' ? open.key : 'none'}
        open={open?.action === 'refund'}
        title="Refund payment"
        description={<>{who}Send the money back first, then record it here. The supplier is told. A refund does not end the plan; use End now for that.</>}
        fieldLabel={open ? `Amount (₱, at most ${peso(remaining(open.payment))})` : 'Amount'}
        min={0.01}
        max={open ? Number(remaining(open.payment)) : 0}
        step="0.01"
        initial={open ? remaining(open.payment) : ''}
        confirmLabel="Record refund"
        destructive
        pending={act.isPending}
        error={act.isError ? withFieldMessage(act.error) : null}
        onConfirm={(amount, text) => open && act.mutate({ target: open, text, amount })}
        onClose={() => setOpen(null)}
      />
    </section>
  )
}

/** Gives a plan without payment, in a dialog so the page stays short. */
function GrantForm({ onDone }: { onDone: (message: string) => void }) {
  const client = useQueryClient()
  const plans = useQuery({ queryKey: adminPlansKey, queryFn: getPlans })
  const paid = plans.data?.plans.filter((plan) => !plan.is_default && plan.is_active) ?? []
  const [supplier, setSupplier] = useState<PickedBusiness | null>(null)
  const [form, setForm] = useState({ plan_code: '', days: '30', reason: '' })
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }))
  const grant = useMutation({
    mutationFn: () => grantSubscription({ supplier: supplier?.slug ?? '', plan_code: form.plan_code || paid[0]?.code || '', days: Number(form.days), reason: form.reason.trim() }),
    onSuccess: (subscription) => {
      onDone(`Gave ${subscription.plan.name} to ${subscription.supplier?.name ?? 'the business'}.`)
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

function SubscriptionsSection({ canAdjust, onDone }: SectionProps) {
  const client = useQueryClient()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<SubscriptionFilter>('current')
  const [page, setPage] = useState(1)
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
      onDone(action === 'extend' ? `Extended ${name} to ${formatDate(subscription.current_period_end)}.`
        : action === 'change' ? `Changed ${name} to ${subscription.plan.name} until ${formatDate(subscription.current_period_end)}.`
          : `Ended the ${subscription.plan.name} plan of ${name}.`)
    },
    onSettled: () => void client.invalidateQueries({ queryKey: adminSubscriptionsKey }),
  })
  const start = (subscription: AdminSubscription, action: SubscriptionAction) => {
    act.reset()
    setOpen({ subscription, action })
  }
  const who = open && <span className="mb-1 block font-medium text-foreground">{open.subscription.supplier?.name} · {open.subscription.plan.name}</span>

  return (
    <section aria-labelledby="subscriptions-heading" className="grid gap-4">
      <h2 id="subscriptions-heading" className="text-lg font-semibold">Subscriptions</h2>
      <form role="search" onSubmit={(event) => { event.preventDefault(); setQ(String(new FormData(event.currentTarget).get('q') ?? '').trim()); setPage(1) }}>
        <FilterBar>
          <FilterField label="Business name"><Input name="q" type="search" maxLength={100} defaultValue={q} /></FilterField>
          <FilterField label="Show">
            <select value={status} onChange={(event) => { setStatus(event.target.value as SubscriptionFilter); setPage(1) }} className={controlClass}>
              <option value="current">Current plans</option>
              <option value="all">All, with ended plans</option>
            </select>
          </FilterField>
          <Button type="submit" variant="outline" className="h-11">Search</Button>
        </FilterBar>
      </form>
      {isFirstLoad(query) && <SkeletonTable label="Loading subscriptions…" columns={canAdjust ? SUB_COLUMNS : SUB_COLUMNS.slice(0, -1)} rows={3} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState>{q ? (status === 'all' ? 'No subscription for this name.' : 'No current subscription for this name.') : 'No business is on a paid plan yet.'}</EmptyState>}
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
                  <Cell label="Given by admin">{subscription.granted ? 'Yes' : 'No'}</Cell>
                  {canAdjust && <ActionsCell>{isCurrent(subscription) && <>
                    {others(subscription).length > 0 && <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => start(subscription, 'change')} aria-label={`Change plan of ${name}`}>Change plan</Button>}
                    <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => start(subscription, 'extend')} aria-label={`Extend ${name}`}>Extend</Button>
                    <Button size="sm" variant="destructive" className={rowButtonClass} onClick={() => start(subscription, 'end')} aria-label={`End plan of ${name} now`}>End now</Button>
                  </>}</ActionsCell>}
                </Row>
              )
            })}
          </DataTable>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['subscription', 'subscriptions']} onPage={setPage} />}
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

/** Manual payments (WP-4.2, OD-06) and current subscriptions. Every action is audited. */
export function AdminPaymentsPage() {
  usePageTitle('Payments')
  const [done, setDone] = useState('')
  const [giving, setGiving] = useState(false)
  const { data: me } = useMe()
  const canAdjust = me?.permissions.includes('payments.adjust') ?? false
  return (
    <AdminPage title="Payments" intro={`Confirm a payment only after the money is in the foreventsPh account.${me && !canAdjust ? ' Only a super admin can refund, or give, change, extend or end a plan.' : ''}`}
      actions={canAdjust && <Button size="lg" variant="outline" onClick={() => setGiving(true)}>Give a plan</Button>}
    >
      <Notice>{done}</Notice>
      <PaymentsSection canAdjust={canAdjust} onDone={setDone} />
      <SubscriptionsSection canAdjust={canAdjust} onDone={setDone} />
      <Dialog open={giving} onOpenChange={setGiving}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><GrantForm onDone={(message) => { setGiving(false); setDone(message) }} /></DialogContent>
      </Dialog>
    </AdminPage>
  )
}

export default AdminPaymentsPage

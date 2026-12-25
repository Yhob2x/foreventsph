import { CalendarDaysIcon, PlusIcon, ReceiptIcon, WalletIcon, WarningIcon } from 'dafyn'
import { Link } from '@inertiajs/react'
import { useState, type ReactNode } from 'react'
import { ComparePackages } from '@/components/planner/compare-packages'
import { ItemDialog } from '@/components/planner/item-dialog'
import { manilaToday } from '@/components/planner/event-form'
import { budgetParts, OPEN_TILE, PAYMENT_LABEL, planDate } from '@/components/planner/plan-text'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useServiceOptions } from '@/components/planner/use-service-options'
import { IconTile, PartsBar } from '@/components/planner/visuals'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { Button } from '@/components/ui/button'
import { addPlanItem, removePlanItem, updatePlanItem, type PlanBudgetItem, type PlanPayment } from '@/lib/event-plans'
import { peso } from '@/lib/format/price'

const Warn = ({ children }: { children: ReactNode }) => <p className="flex items-start gap-2 text-sm font-semibold text-destructive"><WarningIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span>{children}</span></p>

function Total({ label, value, note }: { label: string; value: string | null | undefined; note?: string }) {
  return <div className="min-w-0"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-xl font-semibold break-words tabular-nums">{peso(value) ?? 'Not set'}</dd>{note && <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>}</div>
}

/** A negative amount from the server, as "₱5,000 over". */
const overBy = (amount: string | null | undefined) => peso(amount?.replace('-', ''))

/** Planned is outlined and actual is solid, so the two bars differ without color. Widths only draw; every amount is written out. */
function Bars({ item, max, canEdit }: { item: PlanBudgetItem; max: number; canEdit: boolean }) {
  const width = (amount?: string | null) => `${max > 0 ? Math.max(0, Math.min(100, (Number(amount ?? 0) / max) * 100)) : 0}%`
  return (
    <div aria-hidden="true" className="mt-3 grid gap-0.5">
      {Number(item.planned_amount ?? 0) > 0 && <div title={`Planned ${peso(item.planned_amount)}`} className="h-2.5 min-w-1 rounded-r border border-brand bg-brand-subtle" style={{ width: width(item.planned_amount) }} />}
      {canEdit && Number(item.actual_amount ?? 0) > 0 && <div title={`Actual ${peso(item.actual_amount)}`} className="h-2.5 min-w-1 rounded-r bg-brand" style={{ width: width(item.actual_amount) }} />}
    </div>
  )
}

function BudgetDialog({ plan, item, change, onClose }: { plan: PlanTabProps['plan']; item: PlanBudgetItem | null; change: PlanTabProps['change']; onClose: () => void }) {
  const services = useServiceOptions(item?.supplier_category)
  return (
    <ItemDialog
      title={item ? 'Edit budget item' : 'Add a budget item'}
      isNew={!item}
      submitLabel={item ? 'Save' : 'Add item'}
      fields={[
        { name: 'name', label: 'What is it for?', value: item?.name, required: true, maxLength: 100 },
        { name: 'planned_amount', label: 'Planned amount (PHP)', type: 'amount', value: item?.planned_amount },
        { name: 'quoted_amount', label: 'Quoted by the supplier (PHP)', type: 'amount', value: item?.quoted_amount },
        { name: 'actual_amount', label: 'Actual cost (PHP)', type: 'amount', value: item?.actual_amount, hint: 'What it really costs, once you know. People who can only view the plan do not see this.' },
        // Once payments are written down, they decide this.
        ...(item?.paid_amount ? [] : [{ name: 'payment_status', label: 'Payment', type: 'select' as const, value: item?.payment_status ?? 'unpaid', options: Object.entries(PAYMENT_LABEL).map(([value, label]) => ({ value, label })), hint: 'Your own note. foreventsPh does not handle payments.' }]),
        { name: 'supplier_category', label: 'Service', type: 'select', value: item?.supplier_category?.slug, options: services },
        { name: 'quote_notes', label: 'Quotation notes (optional)', type: 'textarea', value: item?.quote_notes, maxLength: 2000 },
      ]}
      onSubmit={(values) => item
        ? change.save(() => updatePlanItem(plan.id, 'budget-items', item.id, values), 'Budget item saved.')
        : change.save(() => addPlanItem(plan.id, 'budget-items', values), 'Budget item added.')}
      onDelete={item ? () => change.save(() => removePlanItem(plan.id, 'budget-items', item.id), 'Budget item deleted.') : undefined}
      deleteLabel="Delete item"
      onClose={onClose}
    />
  )
}

function PaymentDialog({ plan, payment, change, onClose }: { plan: PlanTabProps['plan']; payment: PlanPayment | null; change: PlanTabProps['change']; onClose: () => void }) {
  return (
    <ItemDialog
      title={payment ? 'Edit payment' : 'Record a payment'}
      description="Your own record of money you paid outside foreventsPh. We do not handle or check payments."
      isNew={!payment}
      submitLabel={payment ? 'Save' : 'Record payment'}
      fields={[
        { name: 'description', label: 'What did you pay for?', value: payment?.description, required: true, maxLength: 150 },
        { name: 'amount', label: 'Amount (PHP)', type: 'amount', value: payment?.amount, required: true },
        { name: 'paid_on', label: 'Date paid', type: 'date', value: payment?.paid_on ?? manilaToday(), required: true },
        { name: 'budget_item', label: 'Budget item', type: 'select', value: payment?.budget_item, options: [{ value: '', label: 'None' }, ...plan.budget.items.map((item) => ({ value: item.id, label: item.name }))] },
        { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: payment?.notes, maxLength: 2000 },
      ]}
      onSubmit={(values) => payment
        ? change.save(() => updatePlanItem(plan.id, 'payments', payment.id, values), 'Payment saved.')
        : change.save(() => addPlanItem(plan.id, 'payments', values), 'Payment recorded.')}
      onDelete={payment ? () => change.save(() => removePlanItem(plan.id, 'payments', payment.id), 'Payment deleted.') : undefined}
      deleteLabel="Delete payment"
      onClose={onClose}
    />
  )
}

function Payments({ plan, change }: PlanTabProps) {
  const [open, setOpen] = useState<PlanPayment | 'new' | null>(null)
  const payments = plan.budget.payments ?? []
  const nameOf = (id: string | null) => plan.budget.items.find((item) => item.id === id)?.name
  return (
    <section aria-labelledby="payments-heading" className="mt-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-prose">
          <h3 id="payments-heading" className="text-lg font-semibold">Payments you recorded</h3>
          <p className="mt-1 text-sm text-muted-foreground">Your own notes. foreventsPh does not handle or check payments, so keep the receipts from your suppliers.</p>
        </div>
        <Button type="button" variant="outline" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Record payment</Button>
      </div>
      {payments.length === 0 ? <Empty icon={ReceiptIcon}><p>No payments recorded yet.</p></Empty> : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {payments.map((payment) => (
            <li key={payment.id} className="flex items-start gap-3 py-3">
              <IconTile><ReceiptIcon /></IconTile>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap justify-between gap-x-4 font-semibold"><span className="break-words">{payment.description}</span><span className="tabular-nums">{peso(payment.amount)}</span></p>
                <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1.5"><CalendarDaysIcon aria-hidden="true" className="size-4 shrink-0" />{planDate(payment.paid_on)}</span>{nameOf(payment.budget_item) && <span className="min-w-0 break-words">{nameOf(payment.budget_item)}</span>}</p>
                {payment.notes && <p className="mt-1 text-sm break-words whitespace-pre-line text-muted-foreground">{payment.notes}</p>}
              </div>
              <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit payment ${payment.description}`} onClick={() => setOpen(payment)}>Edit</Button>
            </li>
          ))}
        </ul>
      )}
      {open && <PaymentDialog plan={plan} payment={open === 'new' ? null : open} change={change} onClose={() => setOpen(null)} />}
    </section>
  )
}

export function BudgetTab({ plan, canEdit, change }: PlanTabProps) {
  const [open, setOpen] = useState<PlanBudgetItem | 'new' | null>(null)
  const [comparing, setComparing] = useState(false)
  const { budget } = plan
  const share = (amount: string | null) => { const percent = Math.round((Number(amount ?? 0) / Number(plan.budget_total ?? 0)) * 100); return Number.isFinite(percent) && percent > 0 ? ` (${percent}% of the budget)` : '' }
  const isEmpty = (item: PlanBudgetItem) => !item.planned_amount && !item.quoted_amount && !item.actual_amount && !item.paid_amount && !item.quote_notes && (item.payment_status ?? 'unpaid') === 'unpaid'
  const filled = budget.items.filter((item) => !isEmpty(item))
  const empty = budget.items.filter(isEmpty)
  const max = Math.max(0, ...budget.items.flatMap((item) => [Number(item.planned_amount ?? 0), Number(item.actual_amount ?? 0)]))

  return (
    <div>
      <TabHeader title="Budget" text={plan.organizer_name ? `Amounts in Philippine pesos. ${plan.organizer_name} organizes this event and sees them too; other suppliers do not.` : 'Your own amounts in Philippine pesos. Suppliers do not see them.'}>
        {/* An event that already has an organizer has nothing to compare. */}
        {!plan.organizer_name && <Button type="button" variant="outline" size="lg" aria-expanded={comparing} onClick={() => setComparing(!comparing)}>{comparing ? 'Close comparison' : 'Compare with full packages'}</Button>}
        {canEdit && <Button type="button" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Add item</Button>}
      </TabHeader>
      {comparing && !plan.organizer_name && <ComparePackages plan={plan} />}
      <div className="mt-6 rounded-lg border border-border p-4 sm:p-6">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-5">
        <Total label="Total budget" value={plan.budget_total} />
        <Total label="Planned" value={budget.planned} note={budget.unplanned !== null && !budget.is_overplanned ? `${peso(budget.unplanned)} not planned yet` : undefined} />
        {canEdit && <Total label="Actual cost" value={budget.actual} note={budget.used_percent != null ? `${budget.used_percent}% of your total budget` : undefined} />}
        {canEdit && <Total label={budget.is_overspent ? 'Over budget by' : 'Remaining'} value={budget.is_overspent ? budget.remaining?.replace('-', '') : budget.remaining} note={budget.remaining === null ? 'Set a total budget first' : undefined} />}
        {canEdit && <Total label="Quoted" value={budget.quoted} note="What suppliers told you" />}
      </dl>
      <PartsBar parts={budgetParts(plan, canEdit)} className="mt-6" />
      {canEdit && <p className="mt-3 text-xs text-muted-foreground">Paid is what you recorded below. Still to pay is the actual cost, or the quote once you paid a part of it, less what you paid.</p>}
      </div>
      {plan.budget_total === null && canEdit && <p className="mt-3 text-sm"><Link href={`/account/plans/${plan.id}/settings`} className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline">Set your total budget</Link></p>}
      {(budget.is_overplanned || budget.is_overspent) && (
        <div className="mt-4 grid gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          {budget.is_overplanned && <Warn>You planned {overBy(budget.unplanned)} more than your total budget.</Warn>}
          {budget.is_overspent && <Warn>Your actual costs are {overBy(budget.remaining)} over your total budget.</Warn>}
        </div>
      )}
      {budget.items.length === 0 ? <Empty icon={WalletIcon}><p>No budget items yet.</p></Empty> : filled.length > 0 && <>
        <h3 className="mt-8 text-lg font-semibold">Where it goes</h3>
        {canEdit && max > 0 && (
          <p aria-hidden="true" className="mt-1 flex flex-wrap gap-x-5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-6 rounded-r border border-brand bg-brand-subtle" /> Planned</span>
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-6 rounded-r bg-brand" /> Actual</span>
          </p>
        )}
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {filled.map((item) => (
            <li key={item.id} className="py-4">
              <div className="flex items-start gap-3">
                <IconTile>{item.supplier_category ? <ServiceIcon slug={item.supplier_category.slug} /> : <WalletIcon />}</IconTile>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">{item.name}</p>
                  <dl className="mt-0.5 flex flex-wrap gap-x-5 gap-y-0.5 text-sm tabular-nums">
                    {item.planned_amount && <div className="flex gap-1.5"><dt className="text-muted-foreground">Planned</dt><dd>{peso(item.planned_amount)}{share(item.planned_amount)}</dd></div>}
                    {canEdit && item.quoted_amount && <div className="flex gap-1.5"><dt className="text-muted-foreground">Quoted</dt><dd>{peso(item.quoted_amount)}</dd></div>}
                    {canEdit && item.actual_amount && <div className="flex gap-1.5"><dt className="text-muted-foreground">Actual</dt><dd>{peso(item.actual_amount)}</dd></div>}
                    {canEdit && item.payment_status && <div className="flex gap-1.5"><dt className="text-muted-foreground">Payment</dt><dd>{PAYMENT_LABEL[item.payment_status]}{item.paid_amount && `, ${peso(item.paid_amount)} so far`}</dd></div>}
                    {canEdit && item.difference && !item.is_over && Number(item.difference) > 0 && <div className="flex gap-1.5"><dt className="text-muted-foreground">Under plan by</dt><dd>{peso(item.difference)}</dd></div>}
                  </dl>
                  <Bars item={item} max={max} canEdit={canEdit} />
                  {item.is_over && <div className="mt-2"><Warn>Costs {overBy(item.difference)} more than planned</Warn></div>}
                  {item.quote_notes && <p className="mt-2 text-sm break-words whitespace-pre-line text-muted-foreground">{item.quote_notes}</p>}
                </div>
                {canEdit && <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit ${item.name}`} onClick={() => setOpen(item)}>Edit</Button>}
              </div>
            </li>
          ))}
        </ul>
      </>}
      {empty.length > 0 && <>
        <h3 className="mt-8 text-lg font-semibold">No amount yet</h3>
        {canEdit && <p className="mt-1 text-sm text-muted-foreground">Choose one to write down what you plan to spend.</p>}
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {empty.map((item) => {
            const content = <>{item.supplier_category ? <ServiceIcon slug={item.supplier_category.slug} className="size-5 shrink-0 text-brand-strong" /> : <WalletIcon aria-hidden="true" className="size-5 shrink-0 text-brand-strong" />}<span className="min-w-0 flex-1 break-words">{item.name}</span></>
            return (
              <li key={item.id}>
                {canEdit
                  ? <button type="button" aria-label={`Edit ${item.name}`} onClick={() => setOpen(item)} className={`${OPEN_TILE} w-full`}>{content}<PlusIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /></button>
                  : <p className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-4 py-2 text-sm font-semibold">{content}</p>}
              </li>
            )
          })}
        </ul>
      </>}
      {canEdit && <Payments plan={plan} canEdit={canEdit} change={change} />}
      {open && <BudgetDialog plan={plan} item={open === 'new' ? null : open} change={change} onClose={() => setOpen(null)} />}
    </div>
  )
}

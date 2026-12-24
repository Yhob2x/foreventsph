import { PlusIcon, WarningIcon } from 'dafyn'
import { Link } from '@inertiajs/react'
import { useState, type ReactNode } from 'react'
import { ItemDialog } from '@/components/planner/item-dialog'
import { PAYMENT_LABEL } from '@/components/planner/plan-text'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useServiceOptions } from '@/components/planner/use-service-options'
import { Button } from '@/components/ui/button'
import { addPlanItem, removePlanItem, updatePlanItem, type PlanBudgetItem } from '@/lib/event-plans'
import { peso } from '@/lib/format/price'

const Warn = ({ children }: { children: ReactNode }) => <p className="flex items-start gap-2 text-sm font-semibold text-destructive"><WarningIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span>{children}</span></p>

function Total({ label, value, note }: { label: string; value: string | null | undefined; note?: string }) {
  return <div className="min-w-0 rounded-lg border border-border p-4"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold break-words tabular-nums">{peso(value) ?? 'Not set'}</dd>{note && <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>}</div>
}

/** A negative amount from the server, as "₱5,000 over". */
const overBy = (amount: string | null | undefined) => peso(amount?.replace('-', ''))

/** Planned is outlined and actual is solid, so the two bars differ without color. Widths only draw; every amount is written out. */
function Bars({ item, max, canEdit }: { item: PlanBudgetItem; max: number; canEdit: boolean }) {
  const width = (amount?: string | null) => `${max > 0 ? Math.max(0, Math.min(100, (Number(amount ?? 0) / max) * 100)) : 0}%`
  return (
    <div aria-hidden="true" className="mt-2 grid gap-0.5">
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
        { name: 'actual_amount', label: 'Actual cost (PHP)', type: 'amount', value: item?.actual_amount, hint: 'What it really costs, once you know. People who can only view the plan do not see this.' },
        { name: 'payment_status', label: 'Payment', type: 'select', value: item?.payment_status ?? 'unpaid', options: Object.entries(PAYMENT_LABEL).map(([value, label]) => ({ value, label })), hint: 'Your own note. foreventsPh does not handle payments.' },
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

export function BudgetTab({ plan, canEdit, change }: PlanTabProps) {
  const [open, setOpen] = useState<PlanBudgetItem | 'new' | null>(null)
  const { budget } = plan
  const max = Math.max(0, ...budget.items.flatMap((item) => [Number(item.planned_amount ?? 0), Number(item.actual_amount ?? 0)]))

  return (
    <div>
      <TabHeader title="Budget" text="Your own amounts in Philippine pesos. Suppliers do not see them.">
        {canEdit && <Button type="button" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Add item</Button>}
      </TabHeader>
      <dl className={`mt-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 ${canEdit ? 'lg:grid-cols-4' : ''}`}>
        <Total label="Total budget" value={plan.budget_total} />
        <Total label="Planned" value={budget.planned} note={budget.unplanned !== null && !budget.is_overplanned ? `${peso(budget.unplanned)} not planned yet` : undefined} />
        {canEdit && <Total label="Actual cost" value={budget.actual} />}
        {canEdit && <Total label={budget.is_overspent ? 'Over budget by' : 'Remaining'} value={budget.is_overspent ? budget.remaining?.replace('-', '') : budget.remaining} note={budget.remaining === null ? 'Set a total budget first' : undefined} />}
      </dl>
      {plan.budget_total === null && canEdit && <p className="mt-3 text-sm"><Link href={`/account/plans/${plan.id}/settings`} className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline">Set your total budget</Link></p>}
      {(budget.is_overplanned || budget.is_overspent) && (
        <div className="mt-4 grid gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          {budget.is_overplanned && <Warn>You planned {overBy(budget.unplanned)} more than your total budget.</Warn>}
          {budget.is_overspent && <Warn>Your actual costs are {overBy(budget.remaining)} over your total budget.</Warn>}
        </div>
      )}
      {budget.items.length === 0 ? <Empty><p>No budget items yet.</p></Empty> : <>
        <h3 className="mt-8 text-lg font-semibold">Where it goes</h3>
        {canEdit && max > 0 && (
          <p aria-hidden="true" className="mt-1 flex flex-wrap gap-x-5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-6 rounded-r border border-brand bg-brand-subtle" /> Planned</span>
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-6 rounded-r bg-brand" /> Actual</span>
          </p>
        )}
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {budget.items.map((item) => (
            <li key={item.id} className="py-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">{item.name}</p>
                  <dl className="mt-0.5 flex flex-wrap gap-x-5 gap-y-0.5 text-sm tabular-nums">
                    <div className="flex gap-1.5"><dt className="text-muted-foreground">Planned</dt><dd>{peso(item.planned_amount) ?? 'Not set'}</dd></div>
                    {canEdit && <div className="flex gap-1.5"><dt className="text-muted-foreground">Actual</dt><dd>{peso(item.actual_amount) ?? 'Not known yet'}</dd></div>}
                    {canEdit && item.payment_status && <div className="flex gap-1.5"><dt className="text-muted-foreground">Payment</dt><dd>{PAYMENT_LABEL[item.payment_status]}</dd></div>}
                  </dl>
                </div>
                {canEdit && <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit ${item.name}`} onClick={() => setOpen(item)}>Edit</Button>}
              </div>
              <Bars item={item} max={max} canEdit={canEdit} />
              {item.is_over && <div className="mt-2"><Warn>Costs more than planned</Warn></div>}
              {item.quote_notes && <p className="mt-2 text-sm break-words whitespace-pre-line text-muted-foreground">{item.quote_notes}</p>}
            </li>
          ))}
        </ul>
      </>}
      {open && <BudgetDialog plan={plan} item={open === 'new' ? null : open} change={change} onClose={() => setOpen(null)} />}
    </div>
  )
}

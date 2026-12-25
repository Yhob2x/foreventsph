import { useQuery, useQueryClient } from '@tanstack/react-query'
import { StoreFrontIcon } from 'dafyn'
import { Link } from '@inertiajs/react'
import { useRef, useState, type ComponentProps } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { ItemDialog } from '@/components/planner/item-dialog'
import { inquiryLine, NOT_A_BOOKING, SUPPLIER_STATUS_LABEL } from '@/components/planner/plan-text'
import { ReplaceDialog } from '@/components/planner/suggestions'
import { SupplierLine } from '@/components/planner/supplier-line'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { fieldClass } from '@/components/planner/event-form'
import { useShown } from '@/components/planner/use-shown'
import { SupplierInquiryDialog } from '@/components/public/on-demand'
import { CompareBox, CompareHint, SeeSideBySide, SupplierComparison, type ComparedRow, type ComparisonLine } from '@/components/public/supplier-comparison'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { eventPlanKeys, planSupplierStatuses, removePlanSupplier, updatePlanSupplier, type Plan, type PlanSupplier, type PlanSupplierStatus } from '@/lib/event-plans'
import { discoveryKeys, getSupplier, type PublicSupplier } from '@/lib/public/discovery'

/** Opens the marketplace's own inquiry form with the event details filled in. Nothing is sent before the person sends it. */
export function MessageButton({ plan, supplier, interest }: { plan: Plan; supplier: Pick<PublicSupplier, 'slug' | 'name'> & Partial<Pick<PublicSupplier, 'contact'>>; interest?: string }) {
  const client = useQueryClient()
  const { data: me } = useMe()
  const [open, setOpen] = useState(false)
  // The plan has the short card; the form needs the full profile.
  const full = useQuery({ queryKey: discoveryKeys.detail(supplier.slug), queryFn: () => getSupplier(supplier.slug), enabled: open })
  // The server links an inquiry to a plan for customer accounts only, and refuses one to your own business.
  const reason = !me ? null
    : me.suppliers.some((own) => own.slug === supplier.slug) ? 'This is your own business, so there is no Message button.'
      : supplier.contact && !supplier.contact.messenger_url ? 'This supplier has no Messenger yet, so you cannot message them from here.'
        : !me.roles.includes('customer') ? 'Only customer accounts can message suppliers from a plan.' : null
  if (reason) return <p className="w-full text-sm text-muted-foreground">{reason}</p>
  if (!me) return null
  return (
    <>
      <Button type="button" className="h-11" aria-busy={open && full.isFetching} onClick={() => { if (open && full.isError) void full.refetch(); setOpen(true) }}>
        {open && full.isFetching ? 'Opening…' : 'Message'}{' '}<span className="sr-only">{supplier.name}</span>
      </Button>
      {open && full.isError && !full.isFetching && <p role="alert" className="w-full text-sm text-destructive">The message form could not be opened. Try again.</p>}
      {open && full.data && <SupplierInquiryDialog supplier={full.data} plan={plan} interest={interest} onClose={() => { setOpen(false); void client.invalidateQueries({ queryKey: eventPlanKeys.plan(plan.id) }) }} />}
    </>
  )
}

/** What the plan itself knows, around the shared lines. */
const planLines = (plan: Plan): Pick<ComponentProps<typeof SupplierComparison<PlanSupplier & ComparedRow>>, 'before' | 'after'> => ({
  before: [['Service', (row) => row.category?.name ?? 'Not set']],
  after: [
    ...(plan.location ? [[`Serves ${plan.location.name}`, (row) => (row.serves_location ? 'Yes' : 'Not listed')] as ComparisonLine<PlanSupplier & ComparedRow>] : []),
    ['Status', (row) => SUPPLIER_STATUS_LABEL[row.status]],
    ['Inquiry', (row) => inquiryLine(row).replace('Inquiry: ', '')],
    ['Your notes', (row) => <span className="whitespace-pre-line">{row.notes || 'None'}</span>],
  ],
})

export function SuppliersTab({ plan, canEdit, change }: PlanTabProps) {
  const [picked, setPicked] = useState<string[]>([])
  const statuses = useShown<PlanSupplierStatus>(change)
  const comparison = useRef<HTMLElement>(null)
  const [notesOf, setNotesOf] = useState<PlanSupplier | null>(null)
  const [replacing, setReplacing] = useState<PlanSupplier | null>(null)
  const [removing, setRemoving] = useState<PlanSupplier | null>(null)
  const groups = new Map<string, PlanSupplier[]>()
  for (const row of plan.suppliers) {
    const name = row.category?.name ?? 'Other'
    groups.set(name, [...(groups.get(name) ?? []), row])
  }
  const comparing = plan.suppliers.flatMap((row) => (picked.includes(row.id) && row.supplier ? [{ ...row, supplier: row.supplier }] : []))
  const nameOf = (row: PlanSupplier) => row.supplier?.name ?? 'the unavailable supplier'

  return (
    <div>
      <TabHeader title="Suppliers" text={NOT_A_BOOKING}>
        {canEdit && <>
          <Button asChild size="lg"><Link href={`/account/plans/${plan.id}/recommendations`}>See suggestions</Link></Button>
          <Button asChild variant="outline" size="lg"><Link href={`/?view=suppliers${plan.location ? `&location=${plan.location.slug}` : ''}`}>Browse suppliers</Link></Button>
        </>}
      </TabHeader>
      {comparing.length >= 2 && <SupplierComparison ref={comparison} rows={comparing} {...planLines(plan)} />}
      {plan.suppliers.length === 0 ? (
        <Empty icon={StoreFrontIcon}><p>No suppliers in this plan yet.</p>{canEdit && <p className="mt-1 text-sm text-muted-foreground">Add them from the suggestions, or with "Add to plan" on any supplier's profile.</p>}</Empty>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-8">
          {plan.suppliers.length > 1 && canEdit && <CompareHint count={comparing.length} />}
          {[...groups].map(([name, rows]) => (
            <section key={name} aria-label={name}>
              <h3 className="flex items-center gap-2 text-lg font-semibold"><ServiceIcon slug={rows[0].category?.slug} className="size-6 shrink-0 text-brand-strong" />{name}</h3>
              <ul className="mt-2 grid gap-4 lg:grid-cols-2">
                {rows.map((row) => (
                  <li key={row.id} className="min-w-0 rounded-lg border border-border p-4">
                    {row.supplier ? <SupplierLine supplier={row.supplier} /> : <><p className="font-semibold">No longer available</p><p className="text-sm text-muted-foreground">This supplier is not listed on foreventsPh right now.</p></>}
                    {row.supplier && row.serves_location === false && plan.location && <p className="mt-3 text-sm font-semibold text-warning">Does not list {plan.location.name} as a place they serve. Ask them first.</p>}
                    {row.is_from_copy && row.status === 'suggested' && <p className="mt-3 text-sm text-muted-foreground">Came with the plan you copied.</p>}
                    {canEdit ? <>
                      <div className="mt-4 flex flex-wrap items-end gap-3">
                        <label className="min-w-40 flex-1 text-sm font-medium">Status
                          <select aria-label={`Status of ${nameOf(row)}`} value={statuses.of(row.id, row.status)} className={fieldClass} onChange={(event) => {
                            const status = event.target.value as PlanSupplierStatus
                            statuses.set(row.id, status, () => updatePlanSupplier(plan.id, row.id, { status }), `${nameOf(row)}: ${SUPPLIER_STATUS_LABEL[status]}.`)
                          }}>
                            {planSupplierStatuses.map((status) => <option key={status} value={status}>{SUPPLIER_STATUS_LABEL[status]}</option>)}
                          </select>
                        </label>
                        {row.supplier && plan.suppliers.length > 1 && (
                          <CompareBox name={row.supplier.name} checked={picked.includes(row.id)} count={comparing.length} onChange={() => setPicked(picked.includes(row.id) ? picked.filter((id) => id !== row.id) : [...picked, row.id])} />
                        )}
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">{inquiryLine(row)}</p>
                      {row.notes && <p className="mt-2 rounded-md bg-muted p-3 text-sm break-words whitespace-pre-line">{row.notes}</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {row.supplier && <MessageButton plan={plan} supplier={row.supplier} />}
                        <Button type="button" variant="outline" className="h-11 px-4" onClick={() => setNotesOf(row)}>{row.notes ? 'Edit notes' : 'Add notes'}{' '}<span className="sr-only">on {nameOf(row)}</span></Button>
                        {row.category && <Button type="button" variant="outline" className="h-11 px-4" onClick={() => setReplacing(row)}>{row.available ? 'Replace' : 'Find another'}{' '}<span className="sr-only">{row.available ? nameOf(row) : `${name} supplier`}</span></Button>}
                        <Button type="button" variant="ghost" className="h-11 px-4 text-destructive" onClick={() => setRemoving(row)}>Remove{' '}<span className="sr-only">{nameOf(row)}</span></Button>
                      </div>
                    </> : <p className="mt-3 text-sm"><span className="text-muted-foreground">Status:</span> {SUPPLIER_STATUS_LABEL[row.status]}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <SeeSideBySide count={comparing.length} table={comparison} />
        </div>
      )}
      {notesOf && (
        <ItemDialog
          title={`Notes on ${nameOf(notesOf)}`}
          description="Only you and the people who can edit this plan see these notes. The supplier does not."
          fields={[{ name: 'notes', label: 'Notes', type: 'textarea', value: notesOf.notes, maxLength: 2000 }]}
          onSubmit={(values) => change.save(() => updatePlanSupplier(plan.id, notesOf.id, values), 'Notes saved.')}
          onClose={() => setNotesOf(null)}
        />
      )}
      {replacing?.category && <ReplaceDialog plan={plan} row={{ ...replacing, category: replacing.category }} change={change} onClose={() => setReplacing(null)} />}
      <ConfirmDialog
        open={removing !== null}
        title={removing ? `Remove ${nameOf(removing)}?` : ''}
        description="This also deletes your notes on this supplier. Inquiries you sent stay in your inquiries."
        confirmLabel="Remove"
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) change.apply(() => removePlanSupplier(plan.id, removing.id), `${nameOf(removing)} removed.`)
          setRemoving(null)
        }}
      />
    </div>
  )
}

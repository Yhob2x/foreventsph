import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { Notice } from '@/components/admin/list-states'
import { SkeletonCards } from '@/components/skeletons'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminPlansKey, getPlans, peso, updateBillingSettings, updatePlan, type AdminPlan, type PlanCatalogue, type PlanFeature } from '@/lib/admin/billing'
import { withFieldMessage } from '@/lib/auth/form-errors'

const check = 'size-5 accent-[#0057FF]'
const field = 'grid gap-1.5 text-sm'
/** Lowering one of these takes something away from businesses on the plan at once (BR-032, BR-062). */
const CUTTING_LIMITS = ['portfolio.max_photos', 'catalog.max_photos', 'service_areas.max', 'team.max_members']
const limitCount = (value = '') => (value === 'unlimited' ? Infinity : Number(value))

function LimitField({ feature, value, onChange }: { feature: PlanFeature; value: string; onChange: (value: string) => void }) {
  const fieldId = useId()
  if (feature.type === 'boolean') {
    return (
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className={check} checked={value === 'true'} onChange={(event) => onChange(event.target.checked ? 'true' : 'false')} />
        {feature.name}
      </label>
    )
  }
  if (feature.type === 'enum') {
    return (
      <label className={field}>
        <span className="font-medium">{feature.name}</span>
        <select value={value} onChange={(event) => onChange(event.target.value)} className={controlClass}>
          {!value && <option value="">Choose…</option>}
          {(feature.allowed_values ?? []).map((option) => <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>)}
        </select>
      </label>
    )
  }
  const unlimited = value === 'unlimited'
  return (
    <div className={field}>
      <label htmlFor={fieldId} className="font-medium">{feature.name}</label>
      <div className="flex items-center gap-4">
        <Input id={fieldId} type="number" inputMode="numeric" min={0} max={100000} step={1} required={!unlimited} disabled={unlimited}
          value={unlimited ? '' : value} onChange={(event) => onChange(event.target.value)} className="w-28" />
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className={check} checked={unlimited} onChange={(event) => onChange(event.target.checked ? 'unlimited' : '')} />
          Unlimited
        </label>
      </div>
    </div>
  )
}

function PlanCard({ plan, features, onSaved }: { plan: AdminPlan; features: PlanFeature[]; onSaved: (data: PlanCatalogue, name: string) => void }) {
  const initial = {
    name: plan.name, description: plan.description ?? '', price_monthly: String(Number(plan.price_monthly)), price_annual: plan.price_annual === null ? '' : String(Number(plan.price_annual)),
    is_public: plan.is_public, is_active: plan.is_active, limits: plan.limits,
  }
  const [draft, setDraft] = useState(initial)
  const set = (changes: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...changes }))
  const changedLimits = Object.entries(draft.limits).filter(([key, value]) => value !== plan.limits[key])
  const lowered = features.filter(({ key }) => CUTTING_LIMITS.includes(key) && limitCount(draft.limits[key]) < limitCount(plan.limits[key]))
  const [asking, setAsking] = useState(false)
  const save = useMutation({
    // Only what changed, so a page left open does not put back values saved since.
    mutationFn: () => updatePlan(plan.code, {
      ...(draft.name !== initial.name && { name: draft.name.trim() }),
      ...(draft.description !== initial.description && { description: draft.description.trim() || null }),
      ...(draft.price_monthly !== initial.price_monthly && { price_monthly: draft.price_monthly }),
      ...(draft.price_annual !== initial.price_annual && { price_annual: draft.price_annual || null }),
      ...(draft.is_public !== initial.is_public && { is_public: draft.is_public }),
      ...(draft.is_active !== initial.is_active && { is_active: draft.is_active }),
      ...(changedLimits.length > 0 && { limits: Object.fromEntries(changedLimits) }),
    }),
    onSuccess: (data) => onSaved(data, draft.name.trim()),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (lowered.length > 0) setAsking(true)
    else save.mutate()
  }
  const headingId = `plan-${plan.code}`

  return (
    <section aria-labelledby={headingId} className="rounded-lg border border-border">
      <details>
        <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 before:content-['+'] sm:px-5 [[open]>&]:before:content-['−']">
          <h2 id={headingId} className="text-lg font-semibold">{plan.name}</h2>
          <span className="mr-auto text-sm tabular-nums">{peso(plan.price_monthly)} per month</span>
          {plan.is_default ? <StatusPill status="info" label="Default plan" /> : (
            <>
              <span className="text-sm text-muted-foreground tabular-nums">{plan.current_subscribers.toLocaleString('en-PH')} current {plan.current_subscribers === 1 ? 'subscriber' : 'subscribers'}</span>
              <StatusPill status={plan.is_public && plan.is_active ? 'active' : 'inactive'} label={plan.is_public && plan.is_active ? 'Offered' : 'Not offered'} />
            </>
          )}
        </summary>
        <form onSubmit={submit} className="grid gap-5 px-4 pt-2 pb-5 sm:px-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={field}>
              <span className="font-medium">Name</span>
              <Input value={draft.name} required minLength={2} maxLength={100} onChange={(event) => set({ name: event.target.value })} />
            </label>
            <div className={field}>
              <label htmlFor={`${headingId}-price`} className="font-medium">Monthly price (₱)</label>
              <Input id={`${headingId}-price`} type="number" inputMode="decimal" min={0} max={999999.99} step="0.01" required value={plan.is_default ? '0' : draft.price_monthly}
                disabled={plan.is_default} onChange={(event) => set({ price_monthly: event.target.value })} aria-describedby={plan.is_default ? `${headingId}-free` : undefined} />
              {plan.is_default && <span id={`${headingId}-free`} className="text-muted-foreground">The default plan is always free.</span>}
            </div>
            <label className={`${field} sm:col-span-2`}>
              <span className="font-medium">Description</span>
              <textarea value={draft.description} maxLength={500} rows={2} onChange={(event) => set({ description: event.target.value })} className={textareaClass} />
            </label>
            <label className={field}>
              <span className="font-medium">Annual price (₱, optional)</span>
              <Input type="number" inputMode="decimal" min={0} max={9999999.99} step="0.01" value={draft.price_annual} onChange={(event) => set({ price_annual: event.target.value })} />
            </label>
            <div className="grid content-end gap-1">
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className={check} checked={draft.is_public} disabled={plan.is_default} onChange={(event) => set({ is_public: event.target.checked })} />
                Offered to suppliers
              </label>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className={check} checked={draft.is_active} disabled={plan.is_default} onChange={(event) => set({ is_active: event.target.checked })} />
                Active
              </label>
            </div>
          </div>
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">Limits</legend>
            {features.map((feature) => (
              <LimitField key={feature.key} feature={feature} value={draft.limits[feature.key] ?? ''} onChange={(value) => set({ limits: { ...draft.limits, [feature.key]: value } })} />
            ))}
          </fieldset>
          <FormAlert error={save.isError ? withFieldMessage(save.error) : null} />
          <div><Button type="submit" size="lg" className="h-11" disabled={save.isPending}>{save.isPending ? 'Saving…' : `Save ${plan.name}`}</Button></div>
        </form>
      </details>
      <ConfirmDialog
        open={asking}
        title={`Lower the limits of ${plan.name}?`}
        description={<>
          {lowered.map(({ key, name }) => <span key={key} className="block font-medium text-foreground">{name}: from {plan.limits[key]} to {draft.limits[key]}</span>)}
          Every business on this plan is affected. Photos and service areas over the new limits are hidden from customers right away, and editors over the new team size can only view. Nothing is deleted, and all of it comes back if you raise the limit.
        </>}
        confirmLabel="Lower and save"
        onConfirm={() => { setAsking(false); save.mutate() }}
        onClose={() => setAsking(false)}
      />
    </section>
  )
}

function PaymentsSetup({ settings, onSaved }: { settings: PlanCatalogue['settings']; onSaved: (data: PlanCatalogue) => void }) {
  const [instructions, setInstructions] = useState(settings.payment_instructions ?? '')
  const [grace, setGrace] = useState(String(settings.subscription_grace_days))
  const save = useMutation({
    mutationFn: () => updateBillingSettings({ payment_instructions: instructions, subscription_grace_days: Number(grace) }),
    onSuccess: onSaved,
  })
  return (
    <section aria-labelledby="payments-setup" className="rounded-lg border border-border p-4 sm:p-5">
      <form onSubmit={(event) => { event.preventDefault(); save.mutate() }} className="grid gap-4">
        <h2 id="payments-setup" className="text-lg font-semibold">Payments setup</h2>
        <div className={field}>
          <label htmlFor="payment-instructions" className="font-medium">Payment instructions</label>
          <span id="instructions-hint" className="text-muted-foreground">Your GCash or bank details. Suppliers cannot pay without them.</span>
          <textarea id="payment-instructions" value={instructions} maxLength={2000} rows={4} aria-describedby="instructions-hint" onChange={(event) => setInstructions(event.target.value)} className={textareaClass} />
        </div>
        <label className={`${field} sm:w-52`}>
          <span className="font-medium">Grace days after a missed renewal</span>
          <Input type="number" inputMode="numeric" min={0} max={60} step={1} required value={grace} onChange={(event) => setGrace(event.target.value)} />
        </label>
        <FormAlert error={save.isError ? withFieldMessage(save.error) : null} />
        <div><Button type="submit" size="lg" className="h-11" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save payments setup'}</Button></div>
      </form>
    </section>
  )
}

/** Plan editor (WP-4.1): prices, offering and limits live in the database; every save is audited. */
export function AdminPlansPage() {
  usePageTitle('Plans')
  const client = useQueryClient()
  const query = useQuery({ queryKey: adminPlansKey, queryFn: getPlans })
  const [done, setDone] = useState('')
  const saved = (message: string) => (data: PlanCatalogue) => {
    client.setQueryData(adminPlansKey, data)
    setDone(message)
  }

  return (
    <AdminPage title="Plans" intro="Open a plan to change its price and limits.">
      <Notice>{done}</Notice>
      {query.isPending && <SkeletonCards label="Loading plans…" action={false} lines={1} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && (
        <>
          <div className="grid gap-3">
            {query.data.plans.map((plan) => (
              // Keyed by the saved values, so the form shows what the server stored after a save.
              <PlanCard key={`${plan.code}:${JSON.stringify(plan)}`} plan={plan} features={query.data.features} onSaved={(data, name) => saved(`${name} saved.`)(data)} />
            ))}
          </div>
          <PaymentsSetup key={JSON.stringify(query.data.settings)} settings={query.data.settings} onSaved={saved('Payments setup saved.')} />
        </>
      )}
    </AdminPage>
  )
}

export default AdminPlansPage

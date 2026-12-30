import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { SkeletonCards } from '@/components/skeletons'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminPaymentQrUrl, adminPlansKey, getPlans, peso, removePaymentQr, savePaymentQr, updateBillingSettings, updatePlan, type AdminPlan, type PlanCatalogue, type PlanFeature } from '@/lib/admin/billing'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { toast } from '@/lib/toast'

const check = 'size-5 accent-[#0F766E]'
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

const editable = (plan: AdminPlan) => ({
  name: plan.name, description: plan.description ?? '', price_monthly: String(Number(plan.price_monthly)), price_annual: plan.price_annual === null ? '' : String(Number(plan.price_annual)),
  is_public: plan.is_public, is_active: plan.is_active, limits: plan.limits,
})

type PlanCardProps = { plan: AdminPlan; features: PlanFeature[]; open: boolean; onToggle: (open: boolean) => void; onSaved: (data: PlanCatalogue, name: string) => void }

function PlanCard({ plan, features, open, onToggle, onSaved }: PlanCardProps) {
  const initial = editable(plan)
  const [draft, setDraft] = useState(initial)
  const set = (changes: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...changes }))
  const changedLimits = Object.entries(draft.limits).filter(([key, value]) => value !== plan.limits[key])
  const lowered = features.filter(({ key }) => CUTTING_LIMITS.includes(key) && limitCount(draft.limits[key]) < limitCount(plan.limits[key]))
  const [asking, setAsking] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const annual = (value: string) => value === '' ? 'none' : peso(value)
  const prices = [
    draft.price_monthly !== initial.price_monthly && `Monthly price: from ${peso(initial.price_monthly)} to ${peso(draft.price_monthly)}`,
    draft.price_annual !== initial.price_annual && `Annual price: from ${annual(initial.price_annual)} to ${annual(draft.price_annual)}`,
  ].filter((line): line is string => !!line)
  const withdrawn = plan.is_public && plan.is_active && !(draft.is_public && draft.is_active)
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
    // These three reach suppliers: what they pay, what they can buy, what they lose.
    if (lowered.length > 0 || prices.length > 0 || withdrawn) setAsking(true)
    else save.mutate()
  }
  const headingId = `plan-${plan.code}`

  return (
    <section aria-labelledby={headingId} className="rounded-lg border border-border">
      <details open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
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
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" className="h-11" disabled={save.isPending || !dirty}>{save.isPending ? 'Saving…' : `Save ${plan.name}`}</Button>
            {!dirty && <p className="text-sm text-muted-foreground">No changes to save.</p>}
          </div>
        </form>
      </details>
      <ConfirmDialog
        open={asking}
        isSafe={lowered.length === 0 && !withdrawn}
        title={lowered.length > 0 ? `Lower the limits of ${plan.name}?` : withdrawn ? `Stop offering ${plan.name}?` : `Change the price of ${plan.name}?`}
        description={<>
          {prices.length > 0 && (
            <span className="mb-3 block">
              {prices.map((line) => <span key={line} className="block font-medium text-foreground">{line}</span>)}
              Businesses that buy the plan from now on pay the new price. Those on it now keep their price when they renew.
            </span>
          )}
          {withdrawn && <span className="mb-3 block">Suppliers can no longer choose this plan. Businesses on it keep it until their period ends and cannot renew it.</span>}
          {lowered.length > 0 && <>
            {lowered.map(({ key, name }) => <span key={key} className="block font-medium text-foreground">{name}: from {plan.limits[key]} to {draft.limits[key]}</span>)}
            Every business on this plan is affected. Photos and service areas over the new limits are hidden from customers right away, and editors over the new team size can only view. Nothing is deleted, and all of it comes back if you raise the limit.
          </>}
        </>}
        confirmLabel={lowered.length > 0 ? 'Lower and save' : withdrawn ? 'Stop offering' : 'Change the price'}
        onConfirm={() => { setAsking(false); save.mutate() }}
        onClose={() => setAsking(false)}
      />
    </section>
  )
}

/** Only a hint in the empty field: the owner writes the real details, and an untouched field stays empty. */
const INSTRUCTIONS_START = `Send the exact amount shown to [business name].
Scan the QR code, or send to GCash [number]. Then attach your receipt here. We check payments within one working day and tell you in foreventsPh.
Need an invoice? [how to ask]`

function PaymentsSetup({ settings, onSaved }: { settings: PlanCatalogue['settings']; onSaved: (data: PlanCatalogue) => void }) {
  const [instructions, setInstructions] = useState(settings.payment_instructions ?? '')
  const [grace, setGrace] = useState(String(settings.subscription_grace_days))
  const [weekPrice, setWeekPrice] = useState(settings.featured_week_price)
  const [minBusinesses, setMinBusinesses] = useState(String(settings.featured_week_min_businesses))
  const save = useMutation({
    mutationFn: () => updateBillingSettings({ payment_instructions: instructions, subscription_grace_days: Number(grace), featured_week_price: weekPrice, featured_week_min_businesses: Number(minBusinesses) }),
    onSuccess: onSaved,
  })
  return (
    <section aria-labelledby="payments-setup" className="rounded-lg border border-border p-4 sm:p-5">
      <form onSubmit={(event) => { event.preventDefault(); save.mutate() }} className="grid gap-4">
        <h2 id="payments-setup" className="text-lg font-semibold">Payments setup</h2>
        <div className={field}>
          <label htmlFor="payment-instructions" className="font-medium">Payment instructions</label>
          <span id="instructions-hint" className="text-muted-foreground">Shown with the QR code. Suppliers cannot pay while this is empty.</span>
          <textarea id="payment-instructions" value={instructions} maxLength={2000} rows={6} placeholder={INSTRUCTIONS_START} aria-describedby="instructions-hint" onChange={(event) => setInstructions(event.target.value)} className={textareaClass} />
        </div>
        <label className={`${field} sm:w-52`}>
          <span className="font-medium">Grace days after a missed renewal</span>
          <Input type="number" inputMode="numeric" min={0} max={60} step={1} required value={grace} onChange={(event) => setGrace(event.target.value)} />
        </label>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <label className={field}>
            <span className="font-medium">Price of a featured week (₱)</span>
            <Input type="number" inputMode="decimal" min={1} max={99999.99} step="0.01" required value={weekPrice} onChange={(event) => setWeekPrice(event.target.value)} />
          </label>
          <label className={field}>
            <span className="font-medium">Businesses a category and town need before weeks are sold</span>
            <Input type="number" inputMode="numeric" min={1} max={1000} step={1} required value={minBusinesses} onChange={(event) => setMinBusinesses(event.target.value)} />
          </label>
        </div>
        <FormAlert error={save.isError ? withFieldMessage(save.error) : null} />
        <div><Button type="submit" size="lg" className="h-11" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save payments setup'}</Button></div>
      </form>
    </section>
  )
}

/** The QR picture suppliers scan (WP-4.10). Saved at once, apart from the form above it. */
function PaymentQr({ version, onSaved }: { version: string | null; onSaved: (data: PlanCatalogue, message: string) => void }) {
  const [asking, setAsking] = useState(false)
  const save = useMutation({ mutationFn: savePaymentQr, onSuccess: (data) => onSaved(data, 'QR code saved.') })
  const remove = useMutation({ mutationFn: removePaymentQr, onSuccess: (data) => onSaved(data, 'QR code removed.') })
  const busy = save.isPending || remove.isPending
  const failure = save.error ?? remove.error
  return (
    <section aria-labelledby="payment-qr" className="grid gap-4 rounded-lg border border-border p-4 sm:p-5">
      <div>
        <h2 id="payment-qr" className="text-lg font-semibold">Payment QR code</h2>
        <p id="payment-qr-hint" className="text-sm text-muted-foreground">The picture from GCash that suppliers scan to pay you. A JPG, PNG or WebP picture, up to 10 MB. Check that the name on it is yours.</p>
      </div>
      {version ? <img src={adminPaymentQrUrl(version)} alt="The QR code suppliers pay with now" className="w-52 rounded-lg border border-border" /> : <p className="text-sm">No QR code yet. Suppliers see only the payment instructions.</p>}
      <label className={field}>
        <span className="font-medium">{version ? 'Replace the QR code' : 'Upload the QR code'}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="payment-qr-hint" disabled={busy} className="min-h-11 text-sm" onChange={(event) => {
          const file = event.target.files?.[0]
          remove.reset()
          if (file) save.mutate(file)
          event.target.value = ''
        }} />
      </label>
      <p role="status" className="text-sm empty:hidden">{save.isPending && 'Uploading…'}</p>
      <FormAlert error={failure ? withFieldMessage(failure) : null} />
      {version && <div><Button type="button" variant="outline" size="lg" className="h-11" disabled={busy} onClick={() => { save.reset(); setAsking(true) }}>Remove QR code</Button></div>}
      <ConfirmDialog open={asking} title="Remove the QR code?" description="Suppliers then see only the payment instructions." confirmLabel="Remove" onConfirm={() => { setAsking(false); remove.mutate() }} onClose={() => setAsking(false)} />
    </section>
  )
}

/** Plan editor (WP-4.1): prices, offering and limits live in the database; every save is audited. */
export function AdminPlansPage() {
  usePageTitle('Plans')
  const client = useQueryClient()
  const query = useQuery({ queryKey: adminPlansKey, queryFn: getPlans })
  // Kept here, because a saved plan gets a new form and must stay open.
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const saved = (message: string) => (data: PlanCatalogue) => {
    client.setQueryData(adminPlansKey, data)
    toast(message)
  }

  return (
    <AdminPage title="Plans" intro="Open a plan to change its price and limits.">
      {query.isPending && <SkeletonCards label="Loading plans…" action={false} lines={1} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && (
        <>
          <div className="grid gap-3">
            {query.data.plans.map((plan) => (
              // Keyed by the saved values, so the form shows what the server stored after a save.
              <PlanCard key={`${plan.code}:${JSON.stringify(editable(plan))}`} plan={plan} features={query.data.features}
                open={!!open[plan.code]} onToggle={(value) => setOpen((current) => ({ ...current, [plan.code]: value }))} onSaved={(data, name) => saved(`${name} saved.`)(data)} />
            ))}
          </div>
          <PaymentQr version={query.data.settings.payment_qr ?? null} onSaved={(data, message) => saved(message)(data)} />
          <PaymentsSetup key={JSON.stringify({ ...query.data.settings, payment_qr: null })} settings={query.data.settings} onSaved={saved('Payments setup saved.')} />
        </>
      )}
    </AdminPage>
  )
}

export default AdminPlansPage

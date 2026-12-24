import { Link, router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { EventFields, Field } from '@/components/planner/event-fields'
import { fieldErrors, readEventFields, useFocusError } from '@/components/planner/event-form'
import { SkeletonForm } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { leaveFreely, useLeaveWarning } from '@/hooks/use-leave-warning'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { usePageUrl } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { addPlanItem, addPlanSupplier, createPlan, eventPlanKeys, type Plan } from '@/lib/event-plans'
import { discoveryKeys, getSupplier } from '@/lib/public/discovery'

const STEPS = [
  { title: 'Your event', fields: ['title', 'event_type'] },
  { title: 'Date, place and budget', fields: ['event_date', 'location', 'guest_count', 'budget_total', 'is_date_confirmed'] },
  { title: 'Style', fields: ['theme', 'description'] },
]

/** A new plan in three short steps (WP-6.1). Only a name and an event type are needed; it can be made from any step. */
export function AccountPlanNewPage({ eventTypes }: { eventTypes: { slug: string; name: string }[] }) {
  usePageTitle('New plan')
  const { data: me } = useMe()
  if (!me) return <MeStatus title="New plan" loading={<SkeletonForm label="Loading…" fields={2} />} />
  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-10 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">New plan</h1>
      {me.roles.includes('customer') ? <NewPlan eventTypes={eventTypes} /> : <CustomerAccessNote me={me} returnTo="/account/plans/new" subject="Event plans" />}
    </section>
  )
}

function NewPlan({ eventTypes }: { eventTypes: { slug: string; name: string }[] }) {
  const client = useQueryClient()
  const { searchParams } = usePageUrl()
  // From "Add to plan" without a plan yet: what the person wanted to keep goes into the new one.
  const supplier = searchParams.get('supplier')
  const photo = searchParams.get('photo')
  const picked = useQuery({ queryKey: discoveryKeys.detail(supplier ?? ''), queryFn: () => getSupplier(supplier!), enabled: !!supplier })
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [step, setStep] = useState(0)
  // One key for this form: a second try after a lost answer opens the plan that was already made.
  const [requestKey] = useState(() => crypto.randomUUID())
  const [made, setMade] = useState<Plan | null>(null)
  const create = useMutation({
    mutationFn: createPlan,
    onSuccess: async (plan) => {
      leaveFreely() // everything typed is saved
      void client.invalidateQueries({ queryKey: [...eventPlanKeys.mine, 'list'] })
      if (!supplier && !photo) return router.visit(`/account/plans/${plan.id}`, { replace: true })
      try {
        await (supplier ? addPlanSupplier(plan.id, { supplier }) : addPlanItem(plan.id, 'inspirations', { photo: photo! }))
        router.visit(`/account/plans/${plan.id}/${supplier ? 'suppliers' : 'inspiration'}`, { replace: true })
      } catch {
        setMade(plan)
      }
    },
    onError: (cause) => {
      const fields = Object.keys(fieldErrors(toApiError(cause)))
      const at = STEPS.findIndex((entry) => entry.fields.some((field) => fields.includes(field)))
      if (at >= 0) setStep(at)
    },
  })
  const error = create.isError ? toApiError(create.error) : null
  const errors = fieldErrors(error)
  const shownInField = STEPS.some((entry) => entry.fields.some((field) => errors[field]))
  const busy = create.isPending || create.isSuccess
  useFocusError(form, create.error)
  const [dirty, setDirty] = useState(false)
  useLeaveWarning(dirty && !busy)

  // Every step stays in the page, so typed values are kept; the browser cannot point at a wrong box in a hidden one.
  const wrong = (within: number | null) => [...(form.current?.querySelectorAll<HTMLInputElement>('input, select, textarea') ?? [])]
    .find((box) => (within === null || box.closest<HTMLElement>('[data-step]')?.dataset.step === String(within)) && !box.validity.valid)
  const show = (box: HTMLInputElement) => {
    const at = Number(box.closest<HTMLElement>('[data-step]')?.dataset.step)
    if (at !== step) flushSync(() => setStep(at))
    box.reportValidity()
  }
  const go = (to: number) => {
    flushSync(() => setStep(to))
    heading.current?.focus()
  }

  function finish() {
    const box = wrong(null)
    if (box) return show(box)
    if (busy) return
    const data = new FormData(form.current!)
    const text = (key: string) => String(data.get(key) ?? '').trim()
    create.mutate({
      request_key: requestKey, title: text('title'), event_type: text('event_type'), ...readEventFields(data),
      is_date_confirmed: text('event_date') !== '' && data.has('is_date_confirmed'), theme: text('theme') || null, description: text('description') || null,
    })
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (step === STEPS.length - 1) return finish()
    const box = wrong(step)
    if (box) return show(box)
    go(step + 1)
  }

  if (made) {
    return (
      <div className="mt-6 rounded-lg border border-border bg-muted/40 p-6">
        {/* The form is gone, so focus moves here; that also reads it out. */}
        <h2 ref={(node) => node?.focus()} tabIndex={-1} className="text-lg font-semibold outline-none">Your plan is ready</h2>
        <p className="mt-1 text-muted-foreground">The {supplier ? 'supplier' : 'photo'} could not be added to it. It may no longer be public.</p>
        <Button asChild className="mt-4 h-11 px-6"><Link href={`/account/plans/${made.id}`}>Open your plan</Link></Button>
      </div>
    )
  }

  return (
    <form ref={form} noValidate onSubmit={submit} onChange={() => setDirty(true)} className="mt-6">
      <p className="text-sm text-muted-foreground">Step {step + 1} of {STEPS.length}</p>
      <div aria-hidden="true" className="mt-2 grid grid-cols-3 gap-1">{STEPS.map((entry, i) => <span key={entry.title} className={`h-1.5 rounded-full ${i <= step ? 'bg-brand' : 'bg-muted'}`} />)}</div>
      <h2 ref={heading} tabIndex={-1} className="mt-5 text-xl font-semibold outline-none">{STEPS[step].title}</h2>
      {(supplier || photo) && <p className="mt-2 rounded-md bg-brand-subtle p-3 text-sm">We also add {supplier ? picked.data?.name ?? 'the supplier you chose' : 'the photo you chose'} to this plan. Nobody is contacted.</p>}
      {step > 0 && <p className="mt-1 text-sm text-muted-foreground">Everything here is optional. You can fill it in later.</p>}

      <div data-step="0" hidden={step !== 0} className="mt-5">
        <div className="grid gap-5">
          <Field id="new-title" label="Name your plan" hint="Only you and people you invite see it." error={errors.title}>{(props) => <input {...props} name="title" required minLength={2} maxLength={150} placeholder="For example Ana and Ben's wedding" />}</Field>
          <Field id="new-event_type" label="Event type" hint="Planning is open for weddings first. Other event types follow." error={errors.event_type}>
            {(props) => <select {...props} name="event_type" required defaultValue={eventTypes[0]?.slug}>{eventTypes.map((type) => <option key={type.slug} value={type.slug}>{type.name}</option>)}</select>}
          </Field>
        </div>
      </div>
      <div data-step="1" hidden={step !== 1} className="mt-5">
        <EventFields idPrefix="new" errors={errors} />
        <label className="mt-4 flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="is_date_confirmed" className="size-5 accent-primary" /> The event date is confirmed</label>
      </div>
      <div data-step="2" hidden={step !== 2} className="mt-5">
        <div className="grid gap-5">
          <Field id="new-theme" label="Theme" error={errors.theme}>{(props) => <input {...props} name="theme" maxLength={100} placeholder="For example rustic garden" />}</Field>
          <Field id="new-description" label="Description" error={errors.description}>{(props) => <textarea {...props} name="description" rows={4} maxLength={2000} placeholder="What do you have in mind?" />}</Field>
        </div>
      </div>

      {error && !shownInField && <div className="mt-5"><FormAlert error={withFieldMessage(error)} /></div>}
      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-border pt-5">
        {step > 0 && <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={() => go(step - 1)}>Back</Button>}
        <div className="ml-auto flex flex-wrap gap-3">
          {step < STEPS.length - 1 && <Button type="button" variant="outline" size="lg" disabled={busy} onClick={finish}>{busy ? 'Making your plan…' : 'Create plan now'}</Button>}
          <Button type="submit" size="lg" disabled={busy}>{step < STEPS.length - 1 ? 'Next' : busy ? 'Making your plan…' : 'Create plan'}</Button>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Prefer a head start? <Link href="/event-plans" className="inline-flex min-h-11 items-center underline">Use a plan someone shared</Link></p>
    </form>
  )
}

export default AccountPlanNewPage

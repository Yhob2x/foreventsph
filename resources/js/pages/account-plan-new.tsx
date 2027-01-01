import { Link, router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CaretLeftIcon } from 'dafyn'
import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { EventIcon } from '@/components/event-plans/plan-cover'
import { SETTING_LABEL } from '@/components/event-plans/plan-labels'
import { EventFields, Field, PrivateFields } from '@/components/planner/event-fields'
import { fieldErrors, readEventFields, readPrivateFields, readStyleFields, useFocusError } from '@/components/planner/event-form'
import { planDate } from '@/components/planner/plan-text'
import { StyleFields } from '@/components/planner/style-fields'
import { SkeletonForm } from '@/components/skeletons'
import { CategoryIcon } from '@/components/supplier/category-icon'
import { Button } from '@/components/ui/button'
import { leaveFreely, useLeaveWarning } from '@/hooks/use-leave-warning'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { usePageUrl } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { addPlanItem, addPlanSupplier, createPlan, eventPlanKeys, type Plan, type PlanStart } from '@/lib/event-plans'
import { clock } from '@/lib/format/time'
import { peso } from '@/lib/format/price'
import { discoveryKeys, getSupplier } from '@/lib/public/discovery'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

const STEPS = [
  { title: 'Your event', fields: ['title', 'event_type', 'description'] },
  { title: 'Date, place and budget', fields: ['event_date', 'event_time', 'location', 'guest_count', 'budget_total', 'venue_name'] },
  { title: 'Style', fields: ['theme', 'style', 'setting', 'colors'] },
  { title: 'Suppliers and checklist', fields: ['services', 'checklist'] },
  { title: 'Check your plan', fields: [] },
]
/** A choice with a picture. The box or radio inside stays a real one. */
const tileClass = 'relative flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-border p-3 text-center text-sm font-semibold transition-colors duration-150 hover:bg-muted has-checked:border-brand has-checked:bg-brand-subtle has-checked:inset-ring has-checked:inset-ring-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring'
const CHECKLISTS: [PlanStart['checklist'], string, string][] = [
  ['full', 'Common tasks for this event', 'With dates and budget lines. You can change everything.'],
  ['services', 'Only the tasks for finding suppliers', 'A short list, with dates and budget lines.'],
  ['empty', 'Start empty', 'You write every task yourself.'],
]

/** A new plan in short steps (WP-6.1, WP-6.2). Only a name and an event type are needed; it can be made from any step. */
export function AccountPlanNewPage({ eventTypes }: { eventTypes: { slug: string; name: string }[] }) {
  usePageTitle('New plan')
  const { data: me } = useMe()
  if (!me) return <MeStatus title="New plan" loading={<SkeletonForm label="Loading…" fields={2} />} />
  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-4 sm:py-8">
      <Link href="/account/plans" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline"><CaretLeftIcon aria-hidden="true" className="size-4" />My plans</Link>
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
  const [eventType, setEventType] = useState('') // nothing chosen in advance: the checklist follows this choice
  const services = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const [review, setReview] = useState<[label: string, value: string, step: number][]>([])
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
    if (to === STEPS.length - 1) setReview(summary())
    flushSync(() => setStep(to))
    heading.current?.focus()
  }

  function read() {
    const data = new FormData(form.current!)
    const text = (key: string) => String(data.get(key) ?? '').trim()
    const picks = data.getAll('services').map(String)
    return {
      title: text('title'), event_type: text('event_type'), description: text('description') || null,
      ...readEventFields(data), ...readPrivateFields(data), ...readStyleFields(data),
      checklist: text('checklist') as PlanStart['checklist'], ...(picks.length > 0 && { services: picks }),
    }
  }
  /** What the person filled in, in words, with the step to change it. */
  function summary(): [string, string, number][] {
    const input = read()
    const town = form.current!.querySelector<HTMLSelectElement>('select[name="location"]')!
    const rows: [string, string | null | undefined | false, number][] = [
      ['Name', input.title, 0],
      ['Event type', eventTypes.find((type) => type.slug === input.event_type)?.name, 0],
      ['Date', input.event_date && `${planDate(input.event_date, 'long')}, ${input.is_date_confirmed ? 'confirmed' : 'estimated'}`, 1],
      ['Start time', input.event_time && clock(input.event_time), 1],
      ['Town or city', input.location && town.selectedOptions[0]?.text, 1],
      ['Venue', input.venue_name, 1],
      ['Guests', input.guest_count?.toLocaleString('en-PH'), 1],
      ['Budget', input.budget_total && `${peso(input.budget_total)}${input.is_budget_flexible ? ', flexible' : ''}`, 1],
      ['Style', [input.theme, input.style, input.setting && SETTING_LABEL[input.setting], input.colors.length > 0 && `${input.colors.length} ${input.colors.length === 1 ? 'color' : 'colors'}`].filter(Boolean).join(', '), 2],
      ['Suppliers you need', input.services ? services.data?.filter((item) => input.services!.includes(item.slug)).map((item) => item.name).join(', ') : 'The usual ones for this event', 3],
      ['Checklist', CHECKLISTS.find(([value]) => value === input.checklist)?.[1], 3],
    ]
    return rows.map(([label, value, at]) => [label, value || 'Not set yet', at])
  }
  function finish() {
    const box = wrong(null)
    if (box) return show(box)
    if (!busy) create.mutate({ request_key: requestKey, ...read() })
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
      <div aria-hidden="true" className="mt-2 grid grid-cols-5 gap-1">{STEPS.map((entry, i) => <span key={entry.title} className={`h-1.5 rounded-full ${i <= step ? 'bg-brand' : 'bg-muted'}`} />)}</div>
      <h2 ref={heading} tabIndex={-1} className="mt-5 text-xl font-semibold outline-none">{STEPS[step].title}</h2>
      {(supplier || photo) && <p className="mt-2 rounded-md bg-brand-subtle p-3 text-sm">We also add {supplier ? picked.data?.name ?? 'the supplier you chose' : 'the photo you chose'} to this plan. Nobody is contacted.</p>}
      {step > 0 && <p className="mt-1 text-sm text-muted-foreground">{step < STEPS.length - 1 ? 'Everything here is optional. You can fill it in later.' : 'You can change all of this later. After this you can invite people to plan with you.'}</p>}

      <div data-step="0" hidden={step !== 0} className="mt-5">
        <div className="grid gap-5">
          <Field id="new-title" label="Name your plan *" hint="Only you and people you invite see it." error={errors.title}>{(props) => <input {...props} name="title" required minLength={2} maxLength={150} placeholder="For example Ana and Ben's wedding" />}</Field>
          <fieldset>
            <legend className="text-sm font-medium">Event type *</legend>
            <div className="mt-2 grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4">
              {eventTypes.map((type) => (
                <label key={type.slug} className={tileClass}>
                  <input type="radio" name="event_type" required value={type.slug} checked={eventType === type.slug} onChange={() => setEventType(type.slug)} aria-invalid={!!errors.event_type} aria-describedby={errors.event_type ? 'new-event_type-error' : undefined} className="sr-only" />
                  <EventIcon type={type.slug} className="size-8 text-brand-strong" />{type.name}
                </label>
              ))}
            </div>
            {errors.event_type && <p id="new-event_type-error" className="mt-1 field-error">{errors.event_type}</p>}
          </fieldset>
          <Field id="new-description" label="Description (optional)" error={errors.description}>{(props) => <textarea {...props} name="description" rows={4} maxLength={2000} placeholder="What do you have in mind?" />}</Field>
        </div>
      </div>
      <div data-step="1" hidden={step !== 1} className="mt-5">
        <EventFields idPrefix="new" errors={errors} />
        <div className="mt-4"><PrivateFields idPrefix="new" errors={errors} /></div>
      </div>
      <div data-step="2" hidden={step !== 2} className="mt-5">
        <StyleFields idPrefix="new" eventType={eventType} errors={errors} onEdit={() => setDirty(true)} />
      </div>
      <div data-step="3" hidden={step !== 3} className="mt-5">
        <fieldset>
          <legend className="text-sm font-medium">Which suppliers do you need?</legend>
          <p className="mt-1 text-sm text-muted-foreground">Not sure? Leave all of them empty and you start with the usual ones.</p>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {services.data?.map((item) => (
              <label key={item.slug} className={tileClass}>
                <input type="checkbox" name="services" value={item.slug} className="absolute top-2 right-2 size-5 accent-primary" />
                <CategoryIcon iconKey={item.icon_key} className="size-8 text-brand-strong" />{item.name}
              </label>
            ))}
          </div>
          {services.isError && <p className="mt-2 field-error">The services could not be loaded. You can still make the plan.</p>}
        </fieldset>
        <fieldset className="mt-6">
          <legend className="text-sm font-medium">Your checklist</legend>
          <div className="mt-2 grid gap-2">
            {CHECKLISTS.map(([value, label, text]) => (
              <label key={value} className="flex min-h-11 items-start gap-3 rounded-lg border border-border p-3 text-sm has-checked:border-primary has-checked:bg-brand-subtle">
                <input type="radio" name="checklist" value={value} defaultChecked={value === 'full'} className="mt-0.5 size-5 shrink-0 accent-primary" />
                <span><span className="block font-semibold">{label}</span><span className="text-muted-foreground">{text}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <dl data-step="4" hidden={step !== 4} className="mt-5 divide-y divide-border border-y border-border text-sm">
        {review.map(([label, value, at]) => (
          <div key={label} className="flex items-center gap-3 py-1">
            <div className="min-w-0 flex-1 py-1"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold break-words">{value}</dd></div>
            <dd><Button type="button" variant="ghost" className="h-11 px-3" disabled={busy} aria-label={`Change ${label.toLowerCase()}`} onClick={() => go(at)}>Change</Button></dd>
          </div>
        ))}
      </dl>

      {error && !shownInField && <div className="mt-5"><FormAlert error={withFieldMessage(error)} /></div>}
      <div className="mt-8 flex flex-wrap items-center gap-2 sm:gap-3 border-t border-border pt-5">
        {step > 0 && <Button type="button" variant="ghost" size="lg" className="max-sm:px-3" disabled={busy} onClick={() => go(step - 1)}>Back</Button>}
        <div className="ml-auto flex flex-wrap gap-2 sm:gap-3">
          {step < STEPS.length - 1 && <Button type="button" variant="outline" size="lg" className="max-sm:px-4" disabled={busy} onClick={finish}>{busy ? 'Making your plan…' : 'Create plan now'}</Button>}
          <Button type="submit" size="lg" disabled={busy}>{step < STEPS.length - 1 ? 'Next' : busy ? 'Making your plan…' : 'Create plan'}</Button>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Prefer a head start? <Link href="/event-plans" className="inline-flex min-h-11 items-center underline">Use a plan someone shared</Link></p>
    </form>
  )
}

export default AccountPlanNewPage

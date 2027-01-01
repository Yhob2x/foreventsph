import { router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { EventFields, Field, PrivateFields } from '@/components/planner/event-fields'
import { fieldErrors, readEventFields, readPrivateFields, readStyleFields, useFocusError } from '@/components/planner/event-form'
import { StyleFields } from '@/components/planner/style-fields'
import { TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { Button } from '@/components/ui/button'
import { leaveFreely, useLeaveWarning } from '@/hooks/use-leave-warning'
import { toApiError } from '@/lib/api'
import { deletePlan, eventPlanKeys, updatePlan, type PlanDetails } from '@/lib/event-plans'
import { listEventTypes, publicTaxonomyKeys } from '@/lib/taxonomy/public'

export function SettingsTab({ plan, change }: PlanTabProps) {
  const client = useQueryClient()
  const [asking, setAsking] = useState(false)
  // What the form shows: its values when it opened, then what was saved. Compared with these, a save sends only what
  // this person changed, also when someone else changed the plan meanwhile.
  const [shown, setShown] = useState<PlanDetails>(() => ({
    event_type: plan.event_type.slug, title: plan.title, theme: plan.theme, style: plan.style, setting: plan.setting, colors: plan.colors, description: plan.description, event_date: plan.event_date, event_time: plan.event_time ?? null, is_date_confirmed: plan.is_date_confirmed,
    location: plan.location?.slug ?? null, guest_count: plan.guest_count, budget_total: plan.budget_total?.replace(/\.00$/, '') ?? null,
    venue_name: plan.venue_name, is_budget_flexible: plan.is_budget_flexible,
  }))
  const [town] = useState(plan.location)
  const eventTypes = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const types = eventTypes.data ?? []
  const save = useMutation({ mutationFn: (input: Partial<PlanDetails>) => change.save(() => updatePlan(plan.id, input), 'Plan saved.') })
  const remove = useMutation({
    mutationFn: () => deletePlan(plan.id),
    onSuccess: () => {
      leaveFreely()
      void client.invalidateQueries({ queryKey: [...eventPlanKeys.mine, 'list'] })
      router.visit('/account/plans', { replace: true })
    },
  })
  const error = save.isError ? toApiError(save.error) : null
  const errors = fieldErrors(error)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusError(formRef, save.error)
  const [dirty, setDirty] = useState(false)
  useLeaveWarning(dirty && !save.isPending)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const form = new FormData(event.currentTarget)
    const text = (key: string) => String(form.get(key) ?? '').trim() || null
    const next: PlanDetails = { title: text('title') ?? '', event_type: text('event_type') ?? shown.event_type, description: text('description'), ...readEventFields(form), ...readPrivateFields(form), ...readStyleFields(form) }
    const input = Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(shown[key as keyof PlanDetails])))
    save.mutate(input, { onSuccess: () => { setShown(next); setDirty(false) } })
  }

  return (
    <div className="max-w-2xl">
      <TabHeader title="Plan settings" text={`${plan.event_type.name}. Changing the event date also moves the estimated dates in your checklist and timeline.`} />
      <form ref={formRef} onSubmit={submit} onChange={() => setDirty(true)} className="mt-6 grid gap-5">
        <Field id="plan-title" label="Plan name" error={errors.title}>{(props) => <input {...props} name="title" required minLength={2} maxLength={150} defaultValue={shown.title} />}</Field>
        <Field id="plan-event_type" label="Event type" hint="Your checklist, budget and suppliers stay as they are." error={errors.event_type}>
          {(props) => (
            <select {...props} key={types.length} name="event_type" defaultValue={shown.event_type}>
              {!types.some((type) => type.slug === plan.event_type.slug) && <option value={plan.event_type.slug}>{plan.event_type.name}</option>}
              {types.map((type) => <option key={type.slug} value={type.slug}>{type.name}</option>)}
            </select>
          )}
        </Field>
        <EventFields idPrefix="plan" defaults={shown} town={town} errors={errors} />
        <PrivateFields idPrefix="plan" defaults={shown} errors={errors} />
        <StyleFields idPrefix="plan" eventType={plan.event_type.slug} defaults={shown} errors={errors} onEdit={() => setDirty(true)} />
        <Field id="plan-description" label="Description (optional)" error={errors.description}>{(props) => <textarea {...props} name="description" rows={4} maxLength={2000} defaultValue={shown.description ?? ''} />}</Field>
        {error && Object.keys(errors).length === 0 && <FormAlert error={error} />}
        <div><Button type="submit" size="lg" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button></div>
      </form>
      {plan.role === 'owner' && (
        <section aria-labelledby="delete-heading" className="mt-10 grid gap-3 border-t border-border pt-8">
          <h3 id="delete-heading" className="text-lg font-semibold">Delete this plan</h3>
          <p className="text-sm text-muted-foreground">Everyone in the plan loses it, and it is no longer shared. Copies other people made stay theirs, and inquiries you sent stay in your inquiries.</p>
          {remove.isError && <FormAlert error={toApiError(remove.error)} />}
          <div><Button type="button" variant="destructive" size="lg" disabled={remove.isPending} onClick={() => setAsking(true)}>{remove.isPending ? 'Deleting…' : 'Delete plan'}</Button></div>
          <ConfirmDialog open={asking} title={`Delete "${plan.title}"?`} description="You cannot undo this." confirmLabel="Delete plan" onClose={() => setAsking(false)} onConfirm={() => { setAsking(false); remove.mutate() }} />
        </section>
      )}
    </div>
  )
}

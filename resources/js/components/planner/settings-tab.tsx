import { router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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

export function SettingsTab({ plan, change }: PlanTabProps) {
  const client = useQueryClient()
  const [asking, setAsking] = useState(false)
  const current: Omit<PlanDetails, 'event_type'> = {
    title: plan.title, theme: plan.theme, style: plan.style, setting: plan.setting, colors: plan.colors, description: plan.description, event_date: plan.event_date, is_date_confirmed: plan.is_date_confirmed,
    location: plan.location?.slug ?? null, guest_count: plan.guest_count, budget_total: plan.budget_total?.replace(/\.00$/, '') ?? null,
    venue_name: plan.venue_name, is_budget_flexible: plan.is_budget_flexible,
  }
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
    const next = { title: text('title') ?? '', description: text('description'), ...readEventFields(form), ...readPrivateFields(form), ...readStyleFields(form) }
    // Only what changed, so someone else's edit of another box is kept.
    const input = Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(current[key as keyof typeof current])))
    save.mutate(input, { onSuccess: () => setDirty(false) })
  }

  return (
    <div className="max-w-2xl">
      <TabHeader title="Plan settings" text={`${plan.event_type.name}. Changing the event date also moves the estimated dates in your checklist and timeline.`} />
      <form ref={formRef} onSubmit={submit} onChange={() => setDirty(true)} className="mt-6 grid gap-5">
        <Field id="plan-title" label="Plan name" error={errors.title}>{(props) => <input {...props} name="title" required minLength={2} maxLength={150} defaultValue={plan.title} />}</Field>
        <EventFields idPrefix="plan" defaults={current} errors={errors} />
        <PrivateFields idPrefix="plan" defaults={current} errors={errors} />
        <StyleFields idPrefix="plan" eventType={plan.event_type.slug} defaults={current} errors={errors} onEdit={() => setDirty(true)} />
        <Field id="plan-description" label="Description (optional)" error={errors.description}>{(props) => <textarea {...props} name="description" rows={4} maxLength={2000} defaultValue={plan.description ?? ''} />}</Field>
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

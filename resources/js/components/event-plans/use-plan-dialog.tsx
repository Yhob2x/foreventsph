import { Link, router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { EventFields, Field } from '@/components/planner/event-fields'
import { fieldErrors, readEventFields } from '@/components/planner/event-form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ApiError, toApiError } from '@/lib/api'
import type { Me } from '@/lib/auth/api'
import { copyPublishedPlan, eventPlanKeys, type CopyPlanInput, type PublishedPlan } from '@/lib/event-plans'

/** The answer in words that fit this dialog; the rest keep the server's. */
function explain(error: ApiError): ApiError {
  return error.status === 404
    ? new ApiError({ message: 'This plan is no longer shared, so it cannot be used.', status: 404, code: error.code, requestId: error.requestId })
    : error
}

/**
 * "Use this plan" (WP-6.1): says what comes along and asks for the reader's own event. `requestKey` belongs to the page,
 * so closing the dialog after a lost answer and trying again still makes one plan; `onNewKey` replaces a used-up key.
 */
export function UsePlanDialog({ plan, me, requestKey, onNewKey, onClose }: { plan: PublishedPlan; me: Me; requestKey: string; onNewKey: () => void; onClose: () => void }) {
  const client = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const copy = useMutation({
    mutationFn: (input: CopyPlanInput) => copyPublishedPlan(plan.slug, input),
    onSuccess: (created) => {
      void client.invalidateQueries({ queryKey: eventPlanKeys.mine })
      router.visit(`/account/plans/${created.id}?copied=1`, { replace: true }) // Back must not offer the same copy again
    },
    onError: (error) => {
      if (['REQUEST_KEY_USED', 'PLAN_DELETED'].includes(toApiError(error).code)) onNewKey()
    },
  })
  const error = copy.isError ? explain(toApiError(copy.error)) : null
  const errors = fieldErrors(error)
  const inField = Object.keys(errors).some((key) => ['title', 'event_date', 'event_time', 'location', 'guest_count', 'budget_total'].includes(key))
  useEffect(() => {
    if (copy.isError) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [copy.isError, copy.error])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (copy.isPending || copy.isSuccess) return
    const data = new FormData(event.currentTarget)
    copy.mutate({ request_key: requestKey, title: String(data.get('title') ?? '').trim(), ...readEventFields(data) })
  }
  const copied = [
    'The checklist and the timeline, with dates set again from your event date',
    plan.budget_items.length > 0 && 'The budget lines and the amounts the creator planned for them',
    plan.suppliers.length > 0 && 'The suppliers, as suggestions. Any that left foreventsPh are marked, so you can look for another',
    plan.inspirations.length > 0 && 'The inspiration photos and ideas',
  ].filter(Boolean)
  const busy = copy.isPending || copy.isSuccess

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Use this plan</DialogTitle>
          <DialogDescription>You get your own private copy of “{plan.title}”. Later changes to the original do not reach your copy.</DialogDescription>
        </DialogHeader>
        {!me.roles.includes('customer') ? <CustomerAccessNote me={me} returnTo={`/event-plans/${plan.slug}?use=1`} subject="Event plans" /> : (
          <form ref={form} onSubmit={submit} className="grid gap-5">
            <div className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <h3 className="font-semibold">You get</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5">{copied.map((text) => <li key={String(text)}>{text}</li>)}</ul>
              </div>
              <div>
                <h3 className="font-semibold">Never copied</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  <li>The creator’s event date and contact details</li>
                  <li>Private notes, quotes, payments and inquiries</li>
                  <li>Bookings. No supplier is contacted or booked</li>
                </ul>
              </div>
            </div>
            <Field id="use-title" label="Name of your plan" error={errors.title}>
              {(props) => <input {...props} name="title" required minLength={2} maxLength={150} defaultValue={plan.title} />}
            </Field>
            <fieldset className="grid gap-3">
              <legend className="mb-1 font-semibold">Your event</legend>
              <p className="text-sm text-muted-foreground">All optional. You can fill these in later.</p>
              <EventFields idPrefix="use" errors={errors} />
            </fieldset>
            {!inField && <FormAlert error={error} />}
            {error?.code === 'PLAN_LIMIT_REACHED' && <Link href="/account/plans" className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline">Go to my plans</Link>}
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" disabled={busy} onClick={onClose}>Cancel</Button>
              <Button type="submit" size="lg" disabled={busy}>{busy ? 'Making your copy…' : 'Make my copy'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

import { LabelText } from '@/components/ui/label-text'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { fieldClass, labelClass, manilaToday, type EventFieldValues, type FieldErrors } from '@/components/planner/event-form'
import type { PlanDetails } from '@/lib/event-plans'
import { AMOUNT_HINT, AMOUNT_PATTERN } from '@/lib/format/price'
import { listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

/** A label, its control and its error, tied together for screen readers. `children` gets the props of the control. */
export function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: (props: { id: string; className: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className={labelClass}><LabelText>{label}</LabelText></label>
      {children({ id, className: fieldClass, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {hint && <p id={`${id}-hint`} className="mt-2 text-sm text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-2 field-error">{error}</p>}
    </div>
  )
}

/** What a new plan and the plan settings ask besides EventFields. None of it is ever published. */
export function PrivateFields({ idPrefix, defaults, errors = {} }: { idPrefix: string; defaults?: Pick<PlanDetails, 'venue_name' | 'is_date_confirmed' | 'is_budget_flexible'>; errors?: FieldErrors }) {
  return (
    <div className="grid gap-2">
      <Field id={`${idPrefix}-venue_name`} label="Venue (optional)" hint="Only people in this plan see it, also when you share the plan." error={errors.venue_name}>{(props) => <input {...props} name="venue_name" maxLength={150} defaultValue={defaults?.venue_name ?? ''} />}</Field>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="is_date_confirmed" defaultChecked={defaults?.is_date_confirmed} className="size-5 accent-primary" /> The event date is confirmed</label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="is_budget_flexible" defaultChecked={defaults?.is_budget_flexible} className="size-5 accent-primary" /> The budget is flexible</label>
    </div>
  )
}

/** Date, start time, town, guests and budget of an event, all optional: the new plan, plan settings and "Use this plan" share them. */
export function EventFields({ idPrefix, defaults, town, errors = {} }: { idPrefix: string; defaults?: Partial<EventFieldValues>; /** The saved town: always a choice, also while the list loads, fails, or no longer has it. */ town?: { slug: string; name: string } | null; errors?: FieldErrors }) {
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const towns = (locations.data ?? []).filter((item) => item.type === 'city' || item.type === 'municipality')
  const today = manilaToday()
  // A plan whose event has passed keeps its date.
  const earliest = defaults?.event_date && defaults.event_date < today ? defaults.event_date : today

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id={`${idPrefix}-event_date`} label="Event date" hint="Not sure yet? Leave it empty." error={errors.event_date}>
        {(props) => <input {...props} name="event_date" type="date" min={earliest} defaultValue={defaults?.event_date ?? ''} />}
      </Field>
      <Field id={`${idPrefix}-event_time`} label="Start time" error={errors.event_time}>
        {(props) => <input {...props} name="event_time" type="time" defaultValue={defaults?.event_time ?? ''} />}
      </Field>
      <Field id={`${idPrefix}-location`} label="Town or city" error={errors.location ?? (locations.isError ? 'Towns could not be loaded. You can add yours later.' : undefined)}>
        {(props) => (
          // The key: options arrive after the first render, and only then can the saved town be selected.
          <select {...props} key={towns.length} name="location" defaultValue={defaults?.location ?? ''}>
            <option value="">{locations.isPending ? 'Loading…' : 'Not decided yet'}</option>
            {town && !towns.some((item) => item.slug === town.slug) && <option value={town.slug}>{town.name}</option>}
            {towns.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        )}
      </Field>
      <Field id={`${idPrefix}-guest_count`} label="Guests" error={errors.guest_count}>
        {(props) => <input {...props} name="guest_count" type="number" inputMode="numeric" min="1" max="65535" defaultValue={defaults?.guest_count ?? ''} />}
      </Field>
      <Field id={`${idPrefix}-budget_total`} label="Total budget (PHP)" error={errors.budget_total}>
        {(props) => <input {...props} name="budget_total" type="text" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} maxLength={20} placeholder="For example 250,000" defaultValue={defaults?.budget_total?.replace(/\.00$/, '') ?? ''} />}
      </Field>
    </div>
  )
}

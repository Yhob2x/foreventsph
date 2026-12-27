import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SavedNote, SectionCard } from '@/components/supplier/section-card'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { attributesKey, getAttributes, replaceAttributes, type AttributeDefinition, type AttributeValue, type CategoryDetails, type Specs } from '@/lib/supplier/attributes-api'
import { businessKey, type Business } from '@/lib/supplier/api'
import { chipClass as chip } from '@/components/ui/chip'
import { cn } from '@/lib/utils'
import { useReportUnsaved } from '@/hooks/use-leave-warning'


/** One detail, rendered from its definition: chips for single/multi, a number with its unit, a switch for yes, a short text box. */
export function Field({ id, field, value, error, onChange }: {
  id: string
  field: AttributeDefinition
  value: AttributeValue
  error?: string
  onChange: (value: AttributeValue) => void
}) {
  const errorId = `${id}-error`
  const described = error ? errorId : undefined
  let control
  if (field.value_type === 'single' || field.value_type === 'multi') {
    const selected = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
    control = (
      <div role="group" aria-labelledby={`${id}-label`} aria-describedby={described} className="flex flex-wrap gap-2">
        {field.options.map((option) => {
          const on = selected.includes(option.key)
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={on}
              className={chip(on)}
              onClick={() => field.value_type === 'single'
                ? onChange(on ? null : option.key)
                : onChange(on ? selected.filter((key) => key !== option.key) : [...selected, option.key])}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    )
  } else if (field.value_type === 'integer') {
    control = (
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={typeof value === 'number' ? value : ''}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          onChange={(e) => onChange(e.target.value === '' ? null : Math.max(0, Math.trunc(Number(e.target.value))))}
          className="h-11 w-32 rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        {field.unit && <span className="text-sm text-muted-foreground">{field.unit}</span>}
      </div>
    )
  } else if (field.value_type === 'text') {
    control = (
      <input
        id={id}
        type="text"
        maxLength={120}
        value={typeof value === 'string' ? value : ''}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    )
  } else {
    // Off means "not stated", so a profile never shows a "No" the supplier did not choose.
    const on = value === true
    control = (
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        aria-describedby={described}
        onClick={() => onChange(on ? null : true)}
        className="flex h-11 w-12 items-center rounded-lg"
      >
        <span aria-hidden="true" className={cn('relative h-7 w-full rounded-full transition-colors', on ? 'bg-primary' : 'bg-muted-foreground')}>
          <span className={cn('absolute top-1 size-5 rounded-full bg-white transition-all', on ? 'left-6' : 'left-1')} />
        </span>
      </button>
    )
  }

  return (
    <div className="grid gap-2">
      {field.value_type === 'integer' || field.value_type === 'text'
        ? <label id={`${id}-label`} htmlFor={id} className="text-sm font-medium">{field.label}</label>
        : <span id={`${id}-label`} className="text-sm font-medium">{field.label}</span>}
      {control}
      {error && <p id={errorId} className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** Spec fields of a service or package form (WP-2.13), rendered from the category's definitions; display only. */
export function SpecFields({ idPrefix, definitions, value, onChange }: {
  idPrefix: string
  definitions: AttributeDefinition[]
  value: Specs
  onChange: (value: Specs) => void
}) {
  if (definitions.length === 0) return null
  return (
    <fieldset className="grid gap-4 rounded-md border border-border p-4">
      <legend className="px-1 text-sm font-semibold">Details</legend>
      {definitions.map((field) => (
        <Field key={field.key} id={`${idPrefix}-${field.key}`} field={field} value={value[field.key] ?? null} onChange={(next) => onChange({ ...value, [field.key]: next })} />
      ))}
    </fieldset>
  )
}

function CategoryDetailsCard({ business, details }: { business: Business; details: CategoryDetails }) {
  const queryClient = useQueryClient()
  const initial = Object.fromEntries(details.attributes.map((a) => [a.key, a.value])) as Record<string, AttributeValue>
  const initialKey = JSON.stringify(initial)
  const [values, setValues] = useState(initial)
  const [syncedKey, setSyncedKey] = useState(initialKey)
  const [justSaved, setJustSaved] = useState(false)
  // After a save (or a business switch), start from the saved values again.
  if (syncedKey !== initialKey) {
    setSyncedKey(initialKey)
    setValues(initial)
  }

  const mutation = useMutation({
    mutationFn: () => replaceAttributes(business.id, details.slug, values),
    onSuccess: (result) => {
      queryClient.setQueryData(attributesKey(business.id), result)
      void queryClient.invalidateQueries({ queryKey: businessKey(business.id), exact: true })
      setJustSaved(true)
    },
  })
  const error = mutation.isError ? toApiError(mutation.error) : null
  const fieldErrors = error?.status === 422 && error.details && typeof error.details === 'object' ? (error.details as Record<string, string[]>) : {}
  const generalError = error && (error.status !== 422 || Object.keys(fieldErrors).some((key) => !key.startsWith('values.'))) ? error : null
  const dirty = JSON.stringify(values) !== initialKey
  useReportUnsaved(dirty && !mutation.isPending) // a save in progress finishes after closing
  const id = `attributes-${details.slug}`

  return (
    <SectionCard id={id} title={`Details for ${details.name}`} description="Shown on your profile as stated by you, and used in search filters. The Verified badge does not cover them.">
      <div className="grid gap-5">
        {details.presentation === 'venue' && !business.show_address && (
          <p className="rounded-md bg-accent px-4 py-3 text-sm">
            For a venue, the address is part of what customers choose. Consider turning on “Show address” in your contact details.
          </p>
        )}
        {details.presentation === 'venue' && (
          <p className="text-sm text-muted-foreground">To show how many guests fit, add a package with a maximum number of guests under Services.</p>
        )}
        {details.attributes.map((field) => (
          <Field
            key={field.key}
            id={`${id}-${field.key}`}
            field={field}
            value={values[field.key] ?? null}
            error={fieldErrors[`values.${field.key}`]?.[0]}
            onChange={(value) => {
              setJustSaved(false)
              setValues((current) => ({ ...current, [field.key]: value }))
            }}
          />
        ))}
        {generalError && <FormAlert error={withFieldMessage(generalError)} />}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="button" size="lg" className="h-11" disabled={mutation.isPending || !dirty} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Saving…' : `Save ${details.name} details`}
          </Button>
          <SavedNote show={justSaved && !dirty} />
        </div>
      </div>
    </SectionCard>
  )
}

/** "Details for {category}" sections in the Edit profile info dialog (WP-2.12), one per category with details. */
export function AttributesSection({ business }: { business: Business }) {
  const query = useQuery({ queryKey: attributesKey(business.id), queryFn: () => getAttributes(business.id) })
  if (query.isPending) return <SkeletonPanel label="Loading category details…" />
  if (!query.data) return <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />

  return (
    <>
      {query.data.filter((details) => details.attributes.length > 0).map((details) => (
        <CategoryDetailsCard key={details.slug} business={business} details={details} />
      ))}
    </>
  )
}

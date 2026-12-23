import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SavedNote, SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useBusinessSaved } from '@/hooks/use-business'
import { toApiError } from '@/lib/api'
import { replaceSelection, type SelectionKind } from '@/lib/supplier/api'
import { useReportUnsaved } from '@/lib/unsaved'

export type SelectionOption = { slug: string; label: string; hint?: string }

type Props = {
  businessId: string
  kind: SelectionKind
  title: string
  description: string
  options: SelectionOption[]
  initial: string[]
  /** Upper limit (plan or rule); null = no limit. */
  max: number | null
  maxReason?: string
  minOne?: boolean
  /** Categories: the first saved slug is the primary one. */
  withPrimary?: boolean
  emptyText: string
}

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((value, i) => value === b[i])
}

/** Checkbox list that replaces a whole selection on save (PUT). */
export function SelectionSection({
  businessId,
  kind,
  title,
  description,
  options,
  initial,
  max,
  maxReason,
  minOne = false,
  withPrimary = false,
  emptyText,
}: Props) {
  const saved = useBusinessSaved()
  const [picked, setSelected] = useState<string[]>(initial)
  // A saved place or category that an admin closed has no checkbox; sending it would fail every save.
  const offered = (slugs: string[]) => options.length === 0 ? slugs : slugs.filter((slug) => options.some((option) => option.slug === slug))
  const selected = offered(picked)
  const [justSaved, setJustSaved] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const initialKey = initial.join('|')
  const [syncedKey, setSyncedKey] = useState(initialKey)

  // When the saved selection changes (after a save or a business switch), start from it again.
  if (syncedKey !== initialKey) {
    setSyncedKey(initialKey)
    setSelected(initial)
  }

  const mutation = useMutation({
    mutationFn: (slugs: string[]) => replaceSelection(businessId, kind, slugs),
    onSuccess: (result) => {
      saved(result)
      setJustSaved(true)
    },
  })

  const atLimit = max !== null && selected.length >= max
  const dirty = !sameList(selected, offered(initial))
  useReportUnsaved(dirty && !mutation.isPending) // a save in progress finishes after closing
  const serverError = mutation.isError ? toApiError(mutation.error) : null
  const fieldError =
    clientError ??
    (serverError?.status === 422 && serverError.details && typeof serverError.details === 'object'
      ? (Object.values(serverError.details as Record<string, string[]>)[0]?.[0] ?? null)
      : null)
  const errorId = `${kind}-error`

  const toggle = (slug: string) => {
    setJustSaved(false)
    setClientError(null)
    setSelected((current) => (current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug]))
  }

  const setPrimary = (slug: string) => {
    setJustSaved(false)
    setSelected((current) => [slug, ...current.filter((s) => s !== slug)])
  }

  const save = () => {
    if (minOne && selected.length === 0) {
      setClientError(`Choose at least one ${kind === 'categories' ? 'category' : 'place'}.`)
      return
    }
    mutation.mutate(selected)
  }

  return (
    <SectionCard id={kind} title={title} description={description}>
      {options.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <fieldset aria-describedby={fieldError ? errorId : undefined} className="grid gap-4">
          <legend className="sr-only">{title}</legend>
          {max !== null && (
            <p className="text-sm" aria-live="polite">
              {selected.length} of {max} chosen{maxReason ? ` · ${maxReason}` : ''}
            </p>
          )}
          <ul className="grid gap-1 sm:grid-cols-2">
            {options.map((option) => {
              const checked = selected.includes(option.slug)
              const id = `${kind}-${option.slug}`
              return (
                <li key={option.slug}>
                  <label htmlFor={id} className="flex min-h-11 items-center gap-3 rounded-md px-2 text-sm hover:bg-muted">
                    <input
                      id={id}
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={checked}
                      disabled={!checked && atLimit}
                      onChange={() => toggle(option.slug)}
                    />
                    <span>
                      {option.label}
                      {option.hint && <span className="text-muted-foreground"> · {option.hint}</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          {withPrimary && selected.length > 1 && (
            <div className="grid max-w-sm gap-2">
              <Label htmlFor={`${kind}-primary`}>Main category</Label>
              <select
                id={`${kind}-primary`}
                className="h-11 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                value={selected[0]}
                onChange={(event) => setPrimary(event.target.value)}
              >
                {selected.map((slug) => (
                  <option key={slug} value={slug}>
                    {options.find((o) => o.slug === slug)?.label ?? slug}
                  </option>
                ))}
              </select>
            </div>
          )}
          {fieldError && (
            <p id={errorId} className="text-sm text-destructive">
              {fieldError}
            </p>
          )}
          {serverError && serverError.status !== 422 && <FormAlert error={serverError} />}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" size="lg" className="h-11" disabled={mutation.isPending || !dirty} onClick={save}>
              {mutation.isPending ? 'Saving…' : `Save ${title.toLowerCase()}`}
            </Button>
            <SavedNote show={justSaved && !dirty} />
          </div>
        </fieldset>
      )}
    </SectionCard>
  )
}

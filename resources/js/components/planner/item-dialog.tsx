import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Field } from '@/components/planner/event-fields'
import { fieldErrors, useFocusError } from '@/components/planner/event-form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError, type ApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount } from '@/lib/format/price'
import { confirmDiscard } from '@/lib/unsaved'

export type ItemField = {
  name: string
  label: string
  type?: 'text' | 'textarea' | 'date' | 'time' | 'number' | 'amount' | 'select' | 'checkbox'
  value?: string | boolean | null
  required?: boolean
  maxLength?: number
  min?: number
  max?: number
  hint?: string
  options?: { value: string; label: string }[]
  /** Texts to pick from; anything else can be typed too. */
  suggestions?: string[]
}
export type ItemValues = Record<string, string | boolean | null>

const boxValue = (field: ItemField) => (typeof field.value === 'string' ? (field.type === 'amount' ? field.value.replace(/\.00$/, '') : field.value) : '')

/**
 * The one form for a task, budget item, date, idea or note of a plan. When editing, only the boxes that changed
 * are sent, so two people working on the same item do not undo each other.
 */
export function ItemDialog({ title, description, fields, isNew, submitLabel = 'Save', onSubmit, onDelete, deleteLabel = 'Delete', onClose, children }: {
  title: string
  description?: string
  fields: ItemField[]
  isNew?: boolean
  submitLabel?: string
  onSubmit: (values: ItemValues) => Promise<unknown>
  onDelete?: () => Promise<unknown>
  deleteLabel?: string
  onClose: () => void
  children?: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [asking, setAsking] = useState(false)
  const errors = fieldErrors(error)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusError(formRef, error)
  const shownInField = fields.some((field) => errors[field.name])

  async function run(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await action()
      onClose()
    } catch (cause) {
      setError(toApiError(cause))
      setAsking(false)
      setBusy(false)
    }
  }

  /** What the boxes hold now: all that are filled in, or only those the person changed. */
  function read(changedOnly: boolean) {
    const form = new FormData(formRef.current!)
    const values: ItemValues = {}
    for (const field of fields) {
      const text = String(form.get(field.name) ?? '').trim()
      const value = field.type === 'checkbox' ? form.has(field.name) : field.type === 'amount' ? cleanAmount(text) : text || null
      const before = field.type === 'checkbox' ? field.value === true : boxValue(field) || null
      if (changedOnly ? value !== before : value !== null) values[field.name] = value
    }
    return values
  }

  /** Escape, a tap outside and Cancel: ask before typed text is lost. */
  function close() {
    if (busy) return
    // A list without a saved choice shows its first option; that is not something the person typed.
    const typed = Object.keys(read(true)).some((name) => !fields.some((field) => field.name === name && field.type === 'select' && !field.value))
    if (!typed || confirmDiscard()) onClose()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation() // a dialog opened from another form
    const values = read(!isNew)
    if (!isNew && Object.keys(values).length === 0) return onClose()
    void run(() => onSubmit(values))
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg">{title}</DialogTitle>
          <DialogDescription className={description ? undefined : 'sr-only'}>{description ?? title}</DialogDescription>
        </DialogHeader>
        <form ref={formRef} onSubmit={submit} className="grid gap-4">
          {children}
          {fields.map((field) => field.type === 'checkbox' ? (
            <label key={field.name} className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name={field.name} defaultChecked={field.value === true} className="size-5 shrink-0 accent-primary" />
              <span>{field.label}{field.hint && <span className="block text-xs text-muted-foreground">{field.hint}</span>}</span>
            </label>
          ) : (
            <Field key={field.name} id={`item-${field.name}`} label={field.label} hint={field.hint} error={errors[field.name]}>
              {(props) => {
                const common = { ...props, name: field.name, required: field.required, defaultValue: boxValue(field) }
                if (field.type === 'textarea') return <textarea {...common} rows={4} maxLength={field.maxLength} />
                // The key: options can arrive after the first render, and only then can the saved one be selected.
                if (field.type === 'select') return <select {...common} key={field.options?.length}>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                if (field.type === 'date') return <input {...common} type="date" min="2000-01-02" max="2099-12-31" />
                if (field.type === 'number') return <input {...common} type="number" inputMode="numeric" min={field.min} max={field.max} />
                if (field.type === 'time') return <input {...common} type="time" />
                if (field.type === 'amount') return <input {...common} type="text" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} maxLength={20} placeholder="₱" />
                return (
                  <>
                    <input {...common} type="text" maxLength={field.maxLength} list={field.suggestions ? `item-${field.name}-list` : undefined} />
                    {field.suggestions && <datalist id={`item-${field.name}-list`}>{field.suggestions.map((text) => <option key={text} value={text} />)}</datalist>}
                  </>
                )
              }}
            </Field>
          ))}
          <FormAlert error={shownInField || !error ? null : withFieldMessage(error)} />
          <DialogFooter className={onDelete ? 'sm:justify-between' : undefined}>
            {onDelete && (asking ? (
              <Button type="button" variant="destructive" size="lg" autoFocus disabled={busy} onClick={() => void run(onDelete)}>Yes, {deleteLabel.toLowerCase()}</Button>
            ) : (
              <Button type="button" variant="ghost" size="lg" className="text-destructive" disabled={busy} onClick={() => setAsking(true)}>{deleteLabel}</Button>
            ))}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" size="lg" disabled={busy} onClick={close}>Cancel</Button>
              <Button type="submit" size="lg" disabled={busy}>{busy ? 'Saving…' : submitLabel}</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

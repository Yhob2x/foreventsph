import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { textareaClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { ApiError } from '@/lib/api'

/** The API's minimum length for a required reason. */
export const MIN_REASON = 5

type FormProps = {
  title: string
  /** Who and what the decision affects, and its consequence. */
  description: ReactNode
  label: string
  /** Adds a second required text the affected side reads, so `label` stays a note for admins. */
  shownLabel?: string
  required?: boolean
  maxLength?: number
  /** More inputs of this decision, above the reason; `blocked` while one of them is missing. */
  extra?: ReactNode
  blocked?: boolean
  confirmLabel: string
  destructive?: boolean
  pending: boolean
  error: ApiError | null
  onConfirm: (reason: string, shownReason: string) => void
  onClose: () => void
}

function ReasonForm({ title, description, label, shownLabel, required = true, maxLength = 2000, extra, blocked = false, confirmLabel, destructive, pending, error, onConfirm, onClose }: FormProps) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [shown, setShown] = useState('')
  const missing = blocked || (required && reason.trim().length < MIN_REASON) || (!!shownLabel && shown.trim().length < MIN_REASON)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!missing) onConfirm(reason.trim(), shown.trim())
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {extra}
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={id} className="font-medium">{label}</label>
        <textarea id={id} value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby={required ? `${id}-hint` : undefined}
          required={required} minLength={required ? MIN_REASON : undefined} maxLength={maxLength} rows={4} className={textareaClass} />
        {required && <p id={`${id}-hint`} className="text-muted-foreground">Use at least {MIN_REASON} characters.</p>}
      </div>
      {shownLabel && (
        <div className="grid gap-1.5 text-sm">
          <label htmlFor={`${id}-shown`} className="font-medium">{shownLabel}</label>
          <textarea id={`${id}-shown`} value={shown} onChange={(event) => setShown(event.target.value)} aria-describedby={`${id}-shown-hint`}
            required minLength={MIN_REASON} maxLength={500} rows={3} className={textareaClass} />
          <p id={`${id}-shown-hint`} className="text-muted-foreground">They read this text. Do not name who reported it.</p>
        </div>
      )}
      <FormAlert error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" disabled={pending} onClick={onClose}>Cancel</Button>
        <Button type="submit" size="lg" variant={destructive ? 'destructive' : 'default'} disabled={pending || missing}>
          {pending ? 'Saving…' : confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** One dialog for every admin decision that is written to the audit log with a reason. */
export function ReasonDialog({ open, ...form }: FormProps & { open: boolean }) {
  // It stays open while saving, so a failure is never hidden.
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value && !form.pending) form.onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md"><ReasonForm {...form} /></DialogContent>
    </Dialog>
  )
}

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
  required?: boolean
  maxLength?: number
  confirmLabel: string
  destructive?: boolean
  pending: boolean
  error: ApiError | null
  onConfirm: (reason: string) => void
  onClose: () => void
}

function ReasonForm({ title, description, label, required = true, maxLength = 2000, confirmLabel, destructive, pending, error, onConfirm, onClose }: FormProps) {
  const id = useId()
  const [reason, setReason] = useState('')
  const missing = required && reason.trim().length < MIN_REASON
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!missing) onConfirm(reason.trim())
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={id} className="font-medium">{label}</label>
        <textarea id={id} value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby={required ? `${id}-hint` : undefined}
          required={required} minLength={required ? MIN_REASON : undefined} maxLength={maxLength} rows={4} className={textareaClass} />
        {required && <p id={`${id}-hint`} className="text-muted-foreground">Use at least {MIN_REASON} characters.</p>}
      </div>
      <FormAlert error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" onClick={onClose}>Cancel</Button>
        <Button type="submit" size="lg" variant={destructive ? 'destructive' : 'default'} disabled={pending || missing}>
          {pending ? 'Saving…' : confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** One dialog for every admin decision that is written to the audit log with a reason. */
export function ReasonDialog({ open, ...form }: FormProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) form.onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md"><ReasonForm {...form} /></DialogContent>
    </Dialog>
  )
}

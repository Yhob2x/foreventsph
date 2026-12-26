import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FilePicker } from '@/components/help/file-picker'
import { Button } from '@/components/ui/button'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import type { ApiError } from '@/lib/api'
import { MESSAGE_MAX_LENGTH } from '@/lib/inquiry-messages'

type Props = {
  label: string
  submitLabel?: string
  /** Fields above the box, inside the form. */
  children?: ReactNode
  /** Beside the send button. */
  actions?: ReactNode
  /** A visitor's chat is text only. */
  withFiles?: boolean
  pending: boolean
  error: ApiError | null
  /** Rejects when it was not sent; the text and files then stay. */
  onSend: (body: string, files: File[]) => Promise<unknown>
}

/** The box to write a support message in (WP-9.15, WP-9.18), the same for the person and the admin. */
export function MessageForm({ label, submitLabel = 'Send message', children, actions, withFiles = false, pending, error, onSend }: Props) {
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const hintId = useId()
  useLeaveWarning(body.trim() !== '' || files.length > 0)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const sent = body.trim()
    if (!sent || pending) return
    void onSend(sent, files).then(() => {
      // What was added while it was being sent stays.
      setBody((now) => (now.trimStart().startsWith(sent) ? now.trimStart().slice(sent.length).trimStart() : now))
      setFiles((now) => now.filter((file) => !files.includes(file)))
    }, () => {})
  }

  return (
    <form onSubmit={submit} aria-busy={pending} className="grid gap-3">
      {children}
      <label className="block text-sm font-medium">
        {label}
        <textarea value={body} onChange={(event) => setBody(event.target.value)} required maxLength={MESSAGE_MAX_LENGTH} rows={3} aria-describedby={hintId}
          className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm" />
      </label>
      {withFiles && <FilePicker files={files} onChange={setFiles} disabled={pending} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id={hintId} className="text-xs text-muted-foreground">{!withFiles && 'Text only. '}{body.length} of {MESSAGE_MAX_LENGTH} characters.</p>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <Button type="submit" className="h-11 px-6" disabled={!body.trim() || pending}>{pending ? 'Sending…' : submitLabel}</Button>
        </div>
      </div>
      {error && <FormAlert error={error} />}
    </form>
  )
}
